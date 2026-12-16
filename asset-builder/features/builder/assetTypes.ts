import {
  Mail,
  LayoutGrid,
  Rows3,
  Image,
  RectangleHorizontal,
  Share2,
  BarChart3,
  FileCode2,
  SquareDashedMousePointer,
} from "lucide-react";

import { AssetType } from "./types";

export const assetTypes: {
  type: AssetType;
  name: string;
  description: string;
  width: number;
  height: number;
  icon: React.ElementType;
  /** Shown under the divider on New asset, with a Beta pill. */
  beta?: boolean;
}[] = [
  {
    type: "email",
    name: "Email",
    description: "Responsive email creative",
    width: 600,
    height: 900,
    icon: Mail,
  },
  {
    type: "email-tiles",
    name: "Email tiles",
    description: "Split-tree email layout",
    width: 600,
    height: 900,
    icon: LayoutGrid,
    beta: true,
  },
  {
    type: "email-dnd",
    name: "Simple email",
    description: "Drop content into an email and place it around other content",
    width: 600,
    height: 900,
    icon: Rows3,
    beta: true,
  },
  {
    type: "email-dad",
    name: "Email DAD",
    description: "Drag a wireframe on the canvas, then export it as a table email",
    width: 600,
    height: 900,
    icon: SquareDashedMousePointer,
    beta: true,
  },
  {
    type: "flyer",
    name: "Flyer",
    description: "Print or digital flyer",
    width: 1080,
    height: 1350,
    icon: Image,
  },
  {
    type: "banner",
    name: "Banner",
    description: "Web advertising banner",
    width: 1200,
    height: 400,
    icon: RectangleHorizontal,
  },
  {
    type: "social",
    name: "Social card",
    description: "Share / Open Graph card",
    width: 1200,
    height: 630,
    icon: Share2,
  },
  {
    type: "infographic",
    name: "Infographic",
    description: "Long-form visual content",
    width: 800,
    height: 2000,
    icon: BarChart3,
  },
  {
    type: "html",
    name: "HTML",
    description: "Imported or custom HTML creative",
    width: 600,
    height: 600,
    icon: FileCode2,
  },
];
