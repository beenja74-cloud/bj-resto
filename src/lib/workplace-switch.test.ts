import { describe, expect, it, vi } from "vitest";
import { switchWorkplace } from "./workplace-switch";

function setup() {
  const events: string[] = [];
  const resume = vi.fn();
  const dependencies = {
    currentSlug: "local-a",
    verifyLocals: vi.fn(async () => [{ slug: "local-b", nombre: "Local B" }]),
    pending: vi.fn(() => ({ count: 0, syncing: false })),
    pause: vi.fn(() => {
      events.push("pause");
      return resume;
    }),
    clearPrivateQueries: vi.fn(async () => {
      events.push("clear");
    }),
    reload: vi.fn(() => {
      events.push("reload");
    }),
  };
  return { dependencies, events, resume };
}

describe("chief workplace switch", () => {
  it("verifies assignments, stops live data, clears private state and reloads the selected branch", async () => {
    const { dependencies, events } = setup();
    await switchWorkplace("local-b", dependencies);
    expect(dependencies.verifyLocals).toHaveBeenCalledOnce();
    expect(events).toEqual(["pause", "clear", "reload"]);
    expect(dependencies.reload).toHaveBeenCalledWith(
      { slug: "local-b", nombre: "Local B" },
      "/auth?sucursal=local-b",
    );
  });
  it("rejects assignments revoked since the selector opened", async () => {
    const { dependencies } = setup();
    dependencies.verifyLocals.mockResolvedValue([]);
    await expect(switchWorkplace("local-b", dependencies)).rejects.toThrow("Ya no tienes acceso");
    expect(dependencies.pause).not.toHaveBeenCalled();
    expect(dependencies.reload).not.toHaveBeenCalled();
  });
  it("keeps unsent orders in their original workplace", async () => {
    const { dependencies } = setup();
    dependencies.pending.mockReturnValue({ count: 1, syncing: false });
    await expect(switchWorkplace("local-b", dependencies)).rejects.toThrow(
      "operaciones pendientes",
    );
    expect(dependencies.reload).not.toHaveBeenCalled();
  });
  it("blocks switching while synchronization is running", async () => {
    const { dependencies } = setup();
    dependencies.pending.mockReturnValue({ count: 0, syncing: true });
    await expect(switchWorkplace("local-b", dependencies)).rejects.toThrow(
      "operaciones pendientes",
    );
    expect(dependencies.verifyLocals).not.toHaveBeenCalled();
  });
  it("rechecks pending work after verification", async () => {
    const { dependencies } = setup();
    dependencies.pending
      .mockReturnValueOnce({ count: 0, syncing: false })
      .mockReturnValue({ count: 1, syncing: false });
    await expect(switchWorkplace("local-b", dependencies)).rejects.toThrow(
      "operaciones pendientes",
    );
    expect(dependencies.pause).not.toHaveBeenCalled();
  });
  it("resumes the original workplace if preparation fails", async () => {
    const { dependencies, resume } = setup();
    dependencies.clearPrivateQueries.mockRejectedValue(new Error("cancel failed"));
    await expect(switchWorkplace("local-b", dependencies)).rejects.toThrow("cancel failed");
    expect(resume).toHaveBeenCalledOnce();
    expect(dependencies.reload).not.toHaveBeenCalled();
  });
  it("does not reset a session when choosing the current local", async () => {
    const { dependencies } = setup();
    await switchWorkplace("local-a", dependencies);
    expect(dependencies.verifyLocals).not.toHaveBeenCalled();
    expect(dependencies.reload).not.toHaveBeenCalled();
  });
});
