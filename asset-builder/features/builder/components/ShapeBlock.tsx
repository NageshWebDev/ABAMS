import type { ShapeProps } from "../types";
import { isLinearShape } from "../utils/shapePresets";

type ShapeBlockProps = ShapeProps & {
  width: number;
  height: number;
  /** Stable id for SVG marker defs when multiple arrows share the page */
  markerKey?: string;
};

function dashArray(
  lineStyle: ShapeProps["lineStyle"],
  strokeWidth: number
): string | undefined {
  if (lineStyle === "dashed") return `${Math.max(8, strokeWidth * 3)} ${Math.max(5, strokeWidth * 2)}`;
  if (lineStyle === "dotted") return `${strokeWidth} ${Math.max(4, strokeWidth * 1.5)}`;
  return undefined;
}

function ArrowMarkers({
  id,
  stroke,
  strokeWidth,
  arrowHead,
}: {
  id: string;
  stroke: string;
  strokeWidth: number;
  arrowHead: ShapeProps["arrowHead"];
}) {
  const size = Math.max(6, strokeWidth * 3.5);
  return (
    <defs>
      {(arrowHead === "end" || arrowHead === "both") && (
        <marker
          id={`${id}-end`}
          markerWidth={size}
          markerHeight={size}
          refX={size * 0.85}
          refY={size / 2}
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path
            d={`M0,0 L${size},${size / 2} L0,${size} Z`}
            fill={stroke}
          />
        </marker>
      )}
      {(arrowHead === "start" || arrowHead === "both") && (
        <marker
          id={`${id}-start`}
          markerWidth={size}
          markerHeight={size}
          refX={size * 0.15}
          refY={size / 2}
          orient="auto-start-reverse"
          markerUnits="userSpaceOnUse"
        >
          <path
            d={`M${size},0 L0,${size / 2} L${size},${size} Z`}
            fill={stroke}
          />
        </marker>
      )}
    </defs>
  );
}

export default function ShapeBlock({
  shape,
  fill,
  stroke,
  strokeWidth,
  opacity,
  cornerRadius,
  lineStyle,
  arrowHead,
  width,
  height,
  markerKey = "shape",
}: ShapeBlockProps) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const sw = Math.max(0, strokeWidth);
  const inset = sw / 2;
  const dash = dashArray(lineStyle, Math.max(1, sw));
  const markerId = `${markerKey}-${shape}`;

  const commonStroke = {
    stroke: sw > 0 ? stroke : "none",
    strokeWidth: sw,
    strokeDasharray: dash,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill,
  };

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="pointer-events-none block h-full w-full overflow-visible"
      style={{ opacity }}
      aria-hidden
    >
      {shape === "rectangle" && (
        <rect
          x={inset}
          y={inset}
          width={Math.max(0, w - sw)}
          height={Math.max(0, h - sw)}
          {...commonStroke}
        />
      )}

      {shape === "rounded-rectangle" && (
        <rect
          x={inset}
          y={inset}
          width={Math.max(0, w - sw)}
          height={Math.max(0, h - sw)}
          rx={Math.max(0, cornerRadius)}
          ry={Math.max(0, cornerRadius)}
          {...commonStroke}
        />
      )}

      {shape === "ellipse" && (
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={Math.max(0, w / 2 - inset)}
          ry={Math.max(0, h / 2 - inset)}
          {...commonStroke}
        />
      )}

      {shape === "triangle" && (
        <polygon
          points={`${w / 2},${inset} ${Math.max(inset, w - inset)},${Math.max(inset, h - inset)} ${inset},${Math.max(inset, h - inset)}`}
          {...commonStroke}
        />
      )}

      {isLinearShape(shape) && (
        <>
          <ArrowMarkers
            id={markerId}
            stroke={stroke}
            strokeWidth={Math.max(1, sw)}
            arrowHead={shape === "arrow" ? arrowHead : "none"}
          />
          <line
            x1={Math.max(inset, sw * 2)}
            y1={h / 2}
            x2={Math.max(inset, w - Math.max(inset, sw * 2))}
            y2={h / 2}
            stroke={stroke}
            strokeWidth={Math.max(1, sw)}
            strokeDasharray={dash}
            strokeLinecap="round"
            fill="none"
            markerStart={
              shape === "arrow" &&
              (arrowHead === "start" || arrowHead === "both")
                ? `url(#${markerId}-start)`
                : undefined
            }
            markerEnd={
              shape === "arrow" &&
              (arrowHead === "end" || arrowHead === "both")
                ? `url(#${markerId}-end)`
                : undefined
            }
          />
        </>
      )}
    </svg>
  );
}
