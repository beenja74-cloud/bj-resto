import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { lookupPublicBranchMetadata } from "./public-branch-meta.server";

const branchSlugSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i);

export const getPublicBranchMetadata = createServerFn({ method: "GET" })
  .validator((data) => z.object({ slug: branchSlugSchema }).parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return lookupPublicBranchMetadata(data.slug);
  });
