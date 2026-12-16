import type { EmailTileSplit } from "../types";

/** A reusable Block → Column → Stack snippet saved in the repo. */
export type EmailBlockTemplateMeta = {
  id: string;
  name: string;
  description?: string;
  /**
   * Optional custom preview image (usually a data URL).
   * When set, the templates panel shows this instead of the schematic.
   */
  thumbnailUrl?: string;
  createdAt: string;
  updatedAt: string;
  /** Relative path under blockTemplates/data */
  file: string;
};

export type EmailBlockTemplate = EmailBlockTemplateMeta & {
  /** Full block node (row of columns). */
  block: EmailTileSplit;
};

export type EmailBlockTemplateManifest = {
  templates: EmailBlockTemplateMeta[];
};
