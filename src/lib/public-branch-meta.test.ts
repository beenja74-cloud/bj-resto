import { describe, expect, it, vi } from "vitest";
import {
  buildPublicBranchHead,
  buildPublicBranchManifest,
  normalizePublicImageUrl,
  type PublicBranchIdentity,
} from "./public-branch-meta";
import { lookupPublicBranchMetadata } from "./public-branch-meta.server";

const branch: PublicBranchIdentity = {
  slug: "cafe-uno",
  branchName: "Casa Centro",
  restaurantName: "Café Uno",
  logoUrl: "/storage/v1/object/public/branding/cafe-uno.png",
  color: "#123456",
  landingTitle: "Café Uno · Centro",
  landingDescription: "Café de especialidad y cocina de barrio.",
  locality: "Santiago",
};

describe("identidad pública SSR por sucursal", () => {
  it("usa el logo y la marca recibidos del backend público en landing y carta", () => {
    const lookup = { status: "found" as const, branch };
    const landing = buildPublicBranchHead("/restaurante/cafe-uno", lookup);
    const menu = buildPublicBranchHead("/carta/cafe-uno", lookup);

    expect(landing?.title).toBe("Café Uno · Centro");
    expect(landing?.siteName).toBe("Café Uno");
    expect(landing?.image).toBe(
      "https://bjresto.com/storage/v1/object/public/branding/cafe-uno.png",
    );
    expect(landing?.iconUrl).toBe(landing?.image);
    expect(landing?.canonical).toBe("https://bjresto.com/restaurante/cafe-uno");
    expect(menu?.title).toBe("Carta de Café Uno · Casa Centro");
    expect(menu?.canonical).toBe("https://bjresto.com/carta/cafe-uno");
    expect(menu?.robots).toBe("index, follow");
  });

  it("canonicaliza el alias QR a la carta y omite su query de mesa", () => {
    const head = buildPublicBranchHead("/c/cafe-uno", { status: "found", branch });
    expect(head?.canonical).toBe("https://bjresto.com/carta/cafe-uno");
  });

  it("no reutiliza identidad de otra sucursal y marca el fallback como noindex", () => {
    const head = buildPublicBranchHead("/carta/cafe-uno", {
      status: "found",
      branch: { ...branch, slug: "otra-sucursal" },
    });
    expect(head?.title).toBe("Sucursal no disponible · BJresto");
    expect(head?.robots).toBe("noindex, nofollow");
    expect(head?.siteName).not.toBe("Café Uno");
  });

  it("rechaza URL de imagen insegura y ofrece fallback neutral sin logo", () => {
    expect(normalizePublicImageUrl("javascript:alert(1)")).toBeNull();
    expect(normalizePublicImageUrl("http://inseguro.example/logo.png")).toBeNull();
    const head = buildPublicBranchHead("/restaurante/cafe-uno", {
      status: "found",
      branch: { ...branch, logoUrl: null },
    });
    expect(head?.image).toBe("https://bjresto.com/assets/brand/bj-servicios-informaticos.webp");
    expect(head?.iconUrl).toBe("/icon.svg");
  });

  it("genera un manifest con nombre, ámbito e icono de la sucursal", () => {
    const manifest = buildPublicBranchManifest(branch);
    expect(manifest["name"]).toBe("Café Uno · Casa Centro");
    expect(manifest["start_url"]).toBe("/restaurante/cafe-uno");
    expect(manifest["icons"]).toEqual([
      {
        src: "https://bjresto.com/storage/v1/object/public/branding/cafe-uno.png",
        sizes: "any",
        type: "image/png",
        purpose: "any maskable",
      },
    ]);
  });

  it("conserva el MIME real del logo WebP en favicon y manifest", () => {
    const bdm = {
      ...branch,
      slug: "bdm-lounge",
      logoUrl: "/assets/bdm-lounge/bdm-lounge-logo.webp",
    };
    const head = buildPublicBranchHead("/carta/bdm-lounge", { status: "found", branch: bdm });
    const manifest = buildPublicBranchManifest(bdm);

    expect(head?.image).toBe("https://bjresto.com/assets/bdm-lounge/bdm-lounge-logo.webp");
    expect(head?.iconUrl).toBe(head?.image);
    expect(head?.iconType).toBe("image/webp");
    expect(manifest["icons"]).toEqual([
      {
        src: head?.image,
        sizes: "any",
        type: "image/webp",
        purpose: "any maskable",
      },
    ]);
  });

  it("consulta sólo el RPC público con publishable key y devuelve campos allowlisted", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify([
            {
              slug: "cafe-uno",
              nombre: "Casa Centro",
              restaurante: "Café Uno",
              restaurante_id: "private-id-must-not-escape",
              activa: true,
              logo_url: branch.logoUrl,
              color: branch.color,
              landing_titulo: branch.landingTitle,
              landing_bajada: branch.landingDescription,
              comuna: branch.locality,
            },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );

    const result = await lookupPublicBranchMetadata("cafe-uno", fetcher);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("/rpc/saas_sucursales_publicas");
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).get("apikey")).toMatch(/^sb_/);
    expect(result).toEqual({ status: "found", branch });
    expect(JSON.stringify(result)).not.toContain("private-id-must-not-escape");
  });

  it("rechaza slugs malformados sin consultar el backend", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const result = await lookupPublicBranchMetadata("../otro-tenant", fetcher);
    expect(result).toEqual({ status: "not_found" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
