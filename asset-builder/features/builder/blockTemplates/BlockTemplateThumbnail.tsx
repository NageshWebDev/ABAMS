import {
  Image as ImageIcon,
  Minus,
  MousePointerClick,
  Smile,
  Space,
  Type,
  type LucideIcon,
} from "lucide-react";

import type { EmailTileContentType, EmailTileNode, EmailTileSplit } from "../types";
import {
  isEmailTileLayoutColumn,
  isEmailTileSlotStack,
  isEmailTileStackRow,
} from "../utils/emailTiles";

export type BlockTemplateSchematic = {
  columns: Array<{
    weight: number;
    stacks: Array<{ contentType: EmailTileContentType | "mixed" | "empty" }>;
  }>;
};

function firstContentType(node: EmailTileNode): EmailTileContentType | "empty" {
  if (node.kind === "content") return node.type;
  for (const child of node.children) {
    const t = firstContentType(child);
    if (t !== "empty") return t;
  }
  return "empty";
}

function stackSlots(node: EmailTileNode): Array<{
  contentType: EmailTileContentType | "mixed" | "empty";
}> {
  if (node.kind === "content") {
    return [{ contentType: node.type }];
  }
  if (isEmailTileSlotStack(node) || node.slotStack) {
    return [{ contentType: firstContentType(node) }];
  }
  if (isEmailTileStackRow(node) || node.stackRow) {
    return [{ contentType: "mixed" }];
  }
  if (isEmailTileLayoutColumn(node) || node.layoutColumn) {
    const stacks = node.children.flatMap((child) => stackSlots(child));
    return stacks.length ? stacks.slice(0, 4) : [{ contentType: "empty" }];
  }
  return [{ contentType: firstContentType(node) }];
}

export function describeBlockSchematic(
  block: EmailTileNode
): BlockTemplateSchematic {
  if (block.kind !== "split" || block.direction !== "row") {
    return {
      columns: [{ weight: 100, stacks: stackSlots(block) }],
    };
  }
  const columns = block.children.map((col) => {
    const weight =
      typeof col.weight === "number" && col.weight > 0 ? col.weight : 1;
    return { weight, stacks: stackSlots(col) };
  });
  return {
    columns: columns.length
      ? columns
      : [{ weight: 100, stacks: [{ contentType: "empty" }] }],
  };
}

const CONTENT_ICON: Record<
  EmailTileContentType | "mixed" | "empty",
  LucideIcon
> = {
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  spacer: Space,
  divider: Minus,
  icon: Smile,
  mixed: Type,
  empty: Type,
};

const CONTENT_TINT: Record<EmailTileContentType | "mixed" | "empty", string> = {
  text: "bg-sky-100 text-sky-700",
  image: "bg-amber-100 text-amber-700",
  button: "bg-emerald-100 text-emerald-700",
  spacer: "bg-zinc-100 text-zinc-400",
  divider: "bg-zinc-100 text-zinc-500",
  icon: "bg-rose-100 text-rose-700",
  mixed: "bg-violet-100 text-violet-700",
  empty: "bg-zinc-100 text-zinc-400",
};

export function BlockTemplateThumbnail({
  block,
  thumbnailUrl,
  className = "",
  size = "sm",
}: {
  block: EmailTileSplit | EmailTileNode;
  /** Custom uploaded preview; falls back to schematic when missing. */
  thumbnailUrl?: string | null;
  className?: string;
  /** `lg` for the preview modal. */
  size?: "sm" | "lg";
}) {
  const custom = thumbnailUrl?.trim();
  const large = size === "lg";

  if (custom) {
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-md ${
          large
            ? "min-h-[220px] bg-[#F9FAFB] p-2"
            : "min-h-16 bg-zinc-100/80 py-1"
        } ${className}`}
        aria-hidden
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={custom}
          alt=""
          className={
            large
              ? "mx-auto block h-auto max-h-[min(52vh,420px)] w-full object-contain object-center"
              : "max-h-28 w-full object-contain object-center"
          }
          draggable={false}
          onError={() => {
            console.warn("[BlockTemplateThumbnail] image failed to load", {
              size,
              srcLen: custom.length,
              srcStart: custom.slice(0, 48),
            });
          }}
          onLoad={() => {
            if (large) {
              console.log("[BlockTemplateThumbnail] lg image loaded", {
                srcLen: custom.length,
              });
            }
          }}
        />
      </div>
    );
  }

  const { columns } = describeBlockSchematic(block);

  return (
    <div
      className={`relative overflow-hidden rounded-md ${
        large ? "min-h-[220px] bg-[#F9FAFB] p-5" : "bg-zinc-100/80 p-2"
      } ${className}`}
      aria-hidden
    >
      <div
        className={`flex w-full items-stretch gap-1.5 ${
          large ? "h-[180px]" : "h-16 gap-1"
        }`}
      >
        {columns.map((col, i) => (
          <div
            key={i}
            className="flex min-w-0 flex-col gap-1"
            style={{ flexGrow: col.weight, flexBasis: 0 }}
          >
            {col.stacks.map((stack, j) => {
              const Icon = CONTENT_ICON[stack.contentType];
              const tint = CONTENT_TINT[stack.contentType];
              return (
                <div
                  key={j}
                  className={`flex min-h-0 flex-1 items-center justify-center rounded-[3px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.04)] ${tint}`}
                >
                  <Icon
                    size={large ? 18 : 11}
                    strokeWidth={2.25}
                    className="opacity-80"
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
