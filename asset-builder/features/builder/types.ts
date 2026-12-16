export type AssetType =
  | "email"
  | "email-tiles"
  | "email-dnd"
  | "email-dad"
  | "flyer"
  | "banner"
  | "social"
  | "infographic"
  | "html";

export type ComponentType =
  | "text"
  | "image"
  | "button"
  | "shape";

export type ShapeKind =
  | "rectangle"
  | "rounded-rectangle"
  | "ellipse"
  | "line"
  | "triangle"
  | "arrow";

export type ShapeLineStyle = "solid" | "dashed" | "dotted";

export type ShapeArrowHead = "none" | "end" | "start" | "both";

// --------------------------------------------------
// Theme
// --------------------------------------------------

export type BackgroundFill = "solid" | "gradient";

export type GradientDirection =
  | "center"
  | "left-right"
  | "right-left"
  | "corner";

export interface BuilderTheme {
  backgroundColor: string;
  backgroundImage?: string;

  backgroundSize:
    | "cover"
    | "contain"
    | "auto";

  backgroundPosition: string;

  /** Artboard fill mode. Defaults to solid when missing (legacy docs). */
  backgroundFill?: BackgroundFill;
  gradientDirection?: GradientDirection;
  gradientFrom?: string;
  gradientTo?: string;

  contentWidth: number;
  contentHeight: number;
}

// --------------------------------------------------
// Layout
// --------------------------------------------------

export interface ComponentLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation: number;
}

// --------------------------------------------------
// Text
// --------------------------------------------------

export interface TextProps {
  text: string;

  fontSize: number;

  color: string;

  fontWeight:
    | "normal"
    | "medium"
    | "semibold"
    | "bold";

  fontStyle:
    | "normal"
    | "italic";

  textDecoration:
    | "none"
    | "underline"
    | "line-through";

  textAlign:
    | "left"
    | "center"
    | "right";

  lineHeight: number;

  letterSpacing: number;

  fontFamily: string;

  /**
   * When true, layer text is an AI prompt; Export for AI emits data-min / data-max.
   */
  markAsPrompt?: boolean;
  /** AI response min length (only when markAsPrompt). */
  promptMinChars?: number;
  /** AI response max length (only when markAsPrompt); must be ≤ box capacity. */
  promptMaxChars?: number;
}

// --------------------------------------------------
// Image
// --------------------------------------------------

export interface ImageProps {
  src: string;

  alt: string;

  objectFit:
    | "cover"
    | "contain"
    | "fill";

  objectPosition: string;

  borderRadius: number;
}

// --------------------------------------------------
// Button
// --------------------------------------------------

export interface ButtonProps {
  text: string;

  href: string;

  backgroundColor: string;

  color: string;

  borderRadius: number;

  fontSize: number;

  textDecoration: "none" | "underline";

  /** When true, CTA label is an AI prompt; Export for AI emits data-min / data-max. */
  markAsPrompt?: boolean;
  promptMinChars?: number;
  promptMaxChars?: number;
}

// --------------------------------------------------
// Shape
// --------------------------------------------------

export interface ShapeProps {
  shape: ShapeKind;

  fill: string;

  stroke: string;

  strokeWidth: number;

  /** 0–1 */
  opacity: number;

  /** Used by rectangle / rounded-rectangle */
  cornerRadius: number;

  lineStyle: ShapeLineStyle;

  /** Used by arrow (and optional line ends) */
  arrowHead: ShapeArrowHead;
}

// --------------------------------------------------
// Components
// --------------------------------------------------

export type BuilderComponent =
  | {
      id: string;

      type: "text";

      locked?: boolean;

      layout: ComponentLayout;

      props: TextProps;
    }
  | {
      id: string;

      type: "image";

      locked?: boolean;

      layout: ComponentLayout;

      props: ImageProps;
    }
  | {
      id: string;

      type: "button";

      locked?: boolean;

      layout: ComponentLayout;

      props: ButtonProps;
    }
  | {
      id: string;

      type: "shape";

      locked?: boolean;

      layout: ComponentLayout;

      props: ShapeProps;
    };

// --------------------------------------------------
// Variants (region × language snapshots)
// --------------------------------------------------

export type VariantKey = string;

/** One artboard within a document (shared theme across pages in v1). */
export interface BuilderPage {
  id: string;
  name: string;
  components: BuilderComponent[];
  /**
   * Block-based email layout (non-dev Design → tabular HTML).
   * When present on an email asset, Design uses the email block editor
   * instead of the free canvas.
   */
  emailBlocks?: EmailBlock[];
  /**
   * Tile email layout (`email-tiles` and `email-dnd`): vertical blocks,
   * each with columns and stacked content (nested tables on export).
   */
  emailTileTree?: EmailTileNode;
  /**
   * Email DAD blocks. A box is a block, like email tiles: stacked
   * vertically, with one card inside. Width and height belong to the box.
   */
  emailDadBoxes?: EmailDadBox[];
  /**
   * Absolute snapshot of every card, used by export. Positions include the box stack.
   * A new card is empty until the user picks image or text.
   */
  emailDadCards?: EmailDadCard[];
}

export type DadImageFit = "cover" | "contain" | "fill" | "none" | "scale-down";

/** A rectangle inside the Email DAD artboard. Empty until the user picks image or text. */
export interface EmailDadContentStyle {
  backgroundColor?: string;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  /** How the image fills its box. Text content ignores this. */
  objectFit?: DadImageFit;
  /** Horizontal text alignment. Omitted text stays left. */
  textAlign?: "left" | "center" | "right";
  /** Vertical text alignment. Omitted text stays at the top. */
  verticalAlign?: "top" | "middle" | "bottom";
}

export interface EmailDadBox {
  id: string;
  width: number;
  height: number;
  /** Cards placed freely inside the box. Coordinates are relative to the box. */
  cards: EmailDadCard[];
  /** Text or image placed on the box, outside any card. */
  pieces?: DadContentLeaf[];
}

/** One piece of content inside a card. Empty until the user picks image or text. */
export interface DadContentLeaf {
  kind: "leaf";
  id: string;
  type: "placeholder" | "image" | "text" | "button";
  imageSrc: string;
  imageAlt: string;
  /** Copy for text, or the CTA label for a button. */
  text: string;
  /** CTA link. Empty until the user sets one. */
  href?: string;
  /** CTA fill. Omitted buttons use the default dark fill. */
  buttonColor?: string;
  /** CTA label color. Omitted buttons use white. */
  textColor?: string;
  imageContent?: EmailDadContentStyle;
  textContent?: EmailDadContentStyle;
  /** Position inside the card content area, or inside the box for a loose piece. */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

/** Content placed beside other content. `row` is left/right, `column` is above/below. */
export interface DadContentSplit {
  kind: "split";
  id: string;
  axis: "row" | "column";
  children: DadContentNode[];
}

/** Free rectangles. Edges may touch. Pieces do not overlap. */
export interface DadContentBoard {
  kind: "board";
  id: string;
  children: DadContentLeaf[];
}

export type DadContentNode = DadContentLeaf | DadContentSplit | DadContentBoard;

export interface EmailDadCard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  imageSrc: string;
  imageAlt: string;
  text: string;
  /** Empty cards stay blank until this is set. */
  contentType?: "image" | "text" | "split" | "button";
  /** CTA link when this card is a single button. */
  href?: string;
  /** CTA fill when this card is a single button. */
  buttonColor?: string;
  /** CTA label color when this card is a single button. */
  textColor?: string;
  /**
   * Several pieces of content inside this card.
   * Omitted cards keep using the single image and text fields.
   */
  content?: DadContentNode;
  /** Fill inside the margin. Omitted cards stay white. */
  backgroundColor?: string;
  /** Space outside the border, inside the card box. */
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  /** Space inside the border, around the image and text. */
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  /** Corner radius in pixels. Omitted cards use the default. */
  borderRadius?: number;
  /** Image content chrome. Omitted cards keep the gray image area. */
  imageContent?: EmailDadContentStyle;
  /** Text content chrome. Omitted cards keep the text inset. */
  textContent?: EmailDadContentStyle;
}

// --------------------------------------------------
// Email blocks (visual email → table HTML)
// --------------------------------------------------

export type EmailBlockType =
  | "header"
  | "hero"
  | "text"
  | "image"
  | "button"
  | "divider"
  | "spacer"
  | "footer"
  | "columns"
  | "productRow"
  | "accent"
  | "featureRow2"
  | "featureRow3"
  | "featureRow4"
  /** Flexible row: predefined column ratios + nestable cell content. */
  | "structure";

export interface EmailBlockBase {
  id: string;
  type: EmailBlockType;
  /** Inner padding (px). Defaults applied in normalize. */
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  /** Outer space (px) — email-safe via wrapper cell padding. */
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  /** Corner radius (px). Limited Outlook support. */
  borderRadius?: number;
  /** Space between columns/cards (px). Used by row/grid blocks. */
  gap?: number;
}

export interface EmailHeaderBlock extends EmailBlockBase {
  type: "header";
  logoText: string;
  logoSrc?: string;
  backgroundColor: string;
  textColor: string;
}

export interface EmailHeroBlock extends EmailBlockBase {
  type: "hero";
  headline: string;
  support: string;
  imageSrc: string;
  imageAlt: string;
  /** Display width in px (clamped to email content width). */
  width?: number;
  /** Display height in px; 0 / omit = auto. */
  height?: number;
  backgroundColor: string;
  textColor: string;
}

export interface EmailTextBlock extends EmailBlockBase {
  type: "text";
  text: string;
  align: "left" | "center" | "right";
  fontSize: number;
  color: string;
  backgroundColor: string;
}

export interface EmailImageBlock extends EmailBlockBase {
  type: "image";
  src: string;
  alt: string;
  href?: string;
  /** Display width in px (clamped to email content width). */
  width?: number;
  /** Display height in px; 0 / omit = auto. */
  height?: number;
  backgroundColor: string;
}

export interface EmailButtonBlock extends EmailBlockBase {
  type: "button";
  label: string;
  href: string;
  align: "left" | "center" | "right";
  backgroundColor: string;
  textColor: string;
  buttonColor: string;
}

export interface EmailDividerBlock extends EmailBlockBase {
  type: "divider";
  color: string;
  backgroundColor: string;
}

export interface EmailSpacerBlock extends EmailBlockBase {
  type: "spacer";
  height: number;
  backgroundColor: string;
}

export interface EmailFooterBlock extends EmailBlockBase {
  type: "footer";
  text: string;
  backgroundColor: string;
  textColor: string;
}

export interface EmailColumnsBlock extends EmailBlockBase {
  type: "columns";
  leftTitle: string;
  leftBody: string;
  rightTitle: string;
  rightBody: string;
  backgroundColor: string;
  textColor: string;
}

/** Image + title/body module; image can sit left or right. */
export interface EmailProductRowBlock extends EmailBlockBase {
  type: "productRow";
  title: string;
  body: string;
  imageSrc: string;
  imageAlt: string;
  imageSide: "left" | "right";
  /** Image column width in px. */
  width?: number;
  /** Image height in px; 0 / omit = auto. */
  height?: number;
  backgroundColor: string;
  textColor: string;
}

/** Short centered band on a colored background. */
export interface EmailAccentBlock extends EmailBlockBase {
  type: "accent";
  text: string;
  backgroundColor: string;
  textColor: string;
}

/** One cell in a feature row. */
export interface EmailFeatureCell {
  title: string;
  body: string;
  backgroundColor: string;
}

/** Single row of 2 colored feature cards. */
export interface EmailFeatureRow2Block extends EmailBlockBase {
  type: "featureRow2";
  textColor: string;
  /** Color behind / between cards. */
  gapColor: string;
  cells: EmailFeatureCell[];
}

/** Single row of 3 colored feature cards. */
export interface EmailFeatureRow3Block extends EmailBlockBase {
  type: "featureRow3";
  textColor: string;
  gapColor: string;
  cells: EmailFeatureCell[];
}

/** Single row of 4 colored feature cards. */
export interface EmailFeatureRow4Block extends EmailBlockBase {
  type: "featureRow4";
  textColor: string;
  gapColor: string;
  cells: EmailFeatureCell[];
}

// --------------------------------------------------
// Structure row (Stripo-like: pick layout → fill cells)
// --------------------------------------------------

export type EmailCellContentType =
  | "text"
  | "image"
  | "button"
  | "spacer"
  | "structure";

export interface EmailCellContentBase {
  id: string;
  type: EmailCellContentType;
}

export interface EmailCellTextContent extends EmailCellContentBase {
  type: "text";
  text: string;
  align: "left" | "center" | "right";
  fontSize: number;
  color: string;
}

export interface EmailCellImageContent extends EmailCellContentBase {
  type: "image";
  src: string;
  alt: string;
  /** Display width in px within the column (clamped). */
  width?: number;
  /** Display height in px; 0 / omit = auto. */
  height?: number;
}

export interface EmailCellButtonContent extends EmailCellContentBase {
  type: "button";
  label: string;
  href: string;
  align: "left" | "center" | "right";
  buttonColor: string;
  textColor: string;
}

export interface EmailCellSpacerContent extends EmailCellContentBase {
  type: "spacer";
  height: number;
}

/** Nested structure living inside a parent section. */
export interface EmailCellStructureContent {
  id: string;
  type: "structure";
  backgroundColor: string;
  /** `row` = side-by-side sections; `stack` = stacked full-width sections. */
  direction?: "row" | "stack";
  columns: EmailStructureColumn[];
}

export type EmailCellContent =
  | EmailCellTextContent
  | EmailCellImageContent
  | EmailCellButtonContent
  | EmailCellSpacerContent
  | EmailCellStructureContent;

export interface EmailStructureColumn {
  id: string;
  /** Percent of row width; columns should sum to ~100 (ignored visually when stacked). */
  widthPct: number;
  backgroundColor: string;
  contents: EmailCellContent[];
}

/**
 * Predefined multi-section structure. Users pick a layout, then resize
 * (row layouts) and edit/move content inside cells.
 */
export interface EmailStructureBlock extends EmailBlockBase {
  type: "structure";
  backgroundColor: string;
  /** `row` = side-by-side; `stack` = vertical sections (2×1, 3×1, 4×1). */
  direction?: "row" | "stack";
  columns: EmailStructureColumn[];
}

export type EmailBlock =
  | EmailHeaderBlock
  | EmailHeroBlock
  | EmailTextBlock
  | EmailImageBlock
  | EmailButtonBlock
  | EmailDividerBlock
  | EmailSpacerBlock
  | EmailFooterBlock
  | EmailColumnsBlock
  | EmailProductRowBlock
  | EmailAccentBlock
  | EmailFeatureRow2Block
  | EmailFeatureRow3Block
  | EmailFeatureRow4Block
  | EmailStructureBlock;

// --------------------------------------------------
// Email tiles (split-tree layout → nested tables)
// --------------------------------------------------

export type EmailTileContentType =
  | "text"
  | "image"
  | "button"
  | "spacer"
  | "divider"
  | "icon";

/** Lucide stroke vs filled look (still SVG — Gmail may strip; easy to swap to PNG later). */
export type EmailTileIconStyle = "outline" | "solid";

/** Where a new sibling is inserted relative to the selected content tile. */
export type EmailTileSplitSide = "left" | "right" | "above" | "below";

export interface EmailTileNodeBase {
  id: string;
  /**
   * Relative width among siblings in a horizontal (row) split.
   * Normalized to ~100. Ignored for vertical (column) stacks — those
   * size to content.
   */
  weight: number;
  backgroundColor?: string;
  /**
   * Uniform inner padding (px). Legacy shorthand — used when per-side
   * values are omitted.
   */
  padding?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  /**
   * Outer spacing (px) around the tile chrome. Email-safe via wrapper
   * cell padding (not CSS margin).
   */
  margin?: number;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  /** Corner radius (px). Defaults to 8 for content tiles. */
  borderRadius?: number;
  /**
   * Min height (px) for layout chrome (block / column / stack).
   * Empty = hug content. Content can still grow taller.
   */
  height?: number;
}

export interface EmailTileText extends EmailTileNodeBase {
  kind: "content";
  type: "text";
  text: string;
  /**
   * When true, the tile is an empty "Choose content" placeholder.
   * When false, it is editable text (even if empty). Legacy empty
   * tiles without this flag are treated as choose-content.
   */
  awaitingContent?: boolean;
  /**
   * Optional inline rich HTML (bold / size / etc. within the tile).
   * When set, used for canvas + export; `text` stays plain for layers.
   */
  richHtml?: string;
  align: "left" | "center" | "right";
  /** Vertical placement when the cell is taller than the text. */
  verticalAlign?: "top" | "middle" | "bottom";
  /** Email-safe font family name (e.g. Arial, Georgia). */
  fontFamily?: string;
  fontSize: number;
  /** Unitless line-height (e.g. 1.5). Defaults to 1.5 when omitted. */
  lineHeight?: number;
  color: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** Optional legacy whole-tile link. Prefer inline links in `richHtml`. */
  href?: string;
}

export interface EmailTileImage extends EmailTileNodeBase {
  kind: "content";
  type: "image";
  src: string;
  alt: string;
  width?: number;
  height?: number;
  href?: string;
  align?: "left" | "center" | "right";
  /** Vertical placement when the cell is taller than the image. */
  verticalAlign?: "top" | "middle" | "bottom";
}

export interface EmailTileButton extends EmailTileNodeBase {
  kind: "content";
  type: "button";
  label: string;
  href: string;
  align: "left" | "center" | "right";
  /** Vertical placement when the cell is taller than the button. */
  verticalAlign?: "top" | "middle" | "bottom";
  buttonColor: string;
  textColor: string;
  /** Use VML bulletproof button markup for Outlook. */
  outlookVml?: boolean;
}

export interface EmailTileSpacer extends EmailTileNodeBase {
  kind: "content";
  type: "spacer";
  height: number;
}

export interface EmailTileDivider extends EmailTileNodeBase {
  kind: "content";
  type: "divider";
  color: string;
  thickness: number;
  /** Horizontal inset from cell edges. */
  inset?: number;
}

export interface EmailTileIcon extends EmailTileNodeBase {
  kind: "content";
  type: "icon";
  /** Lucide PascalCase name, e.g. `Heart`. */
  iconName: string;
  iconStyle: EmailTileIconStyle;
  /** Render size in px. */
  size: number;
  color: string;
  align: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
  href?: string;
  /**
   * Cached PNG data URL for email export (`data:image/png;base64,...`).
   * Filled on the client when the icon is applied or size/color/style changes.
   * Inline SVG is not used — Gmail and Outlook strip it.
   */
  pngDataUrl?: string;
  /** @deprecated Prefer pngDataUrl — kept for older saved docs. */
  svgMarkup?: string;
}

export type EmailTileContent =
  | EmailTileText
  | EmailTileImage
  | EmailTileButton
  | EmailTileSpacer
  | EmailTileDivider
  | EmailTileIcon;

/** `row` = left/right children; `column` = stacked children. */
export interface EmailTileSplit extends EmailTileNodeBase {
  kind: "split";
  direction: "row" | "column";
  children: EmailTileNode[];
  /**
   * When true, row splits stack to a single column under ~600px
   * (export media query / mobile).
   */
  stackOnMobile?: boolean;
  /**
   * Vertical content stack (card): only content children.
   * Distinct from the root list of blocks and from layout columns.
   */
  slotStack?: boolean;
  /**
   * Vertical lane inside a block that can hold multiple stacks / stack rows.
   * Never contains nested columns.
   */
  layoutColumn?: boolean;
  /**
   * Horizontal band of stacks (or stack columns) inside a layout column.
   * Children: slot stacks and/or stack columns — not layout columns.
   */
  stackRow?: boolean;
  /**
   * Vertical band of stacks inside a stack row (cell-local above/below).
   * Children must be slot stacks only.
   */
  stackColumn?: boolean;
  /**
   * Space between children (px).
   * Block / stack row: gap between columns or side-by-side stacks.
   * Column / stack column: gap between stacked children.
   */
  gap?: number;
}

export type EmailTileNode = EmailTileContent | EmailTileSplit;

export interface DocumentVariant {
  region: string;
  language: string;
  /** Full page stack for this locale. */
  pages: BuilderPage[];
  /**
   * Legacy flat layer list. Migrated into pages[0] on load.
   * @deprecated
   */
  components?: BuilderComponent[];
}

// --------------------------------------------------
// Document
// --------------------------------------------------

export interface BuilderDocument {
  id: string;

  name: string;

  assetType: AssetType | null;

  region: string;

  language: string;

  theme: BuilderTheme;

  /** Ordered artboards. Shared theme applies to all. */
  pages: BuilderPage[];

  /**
   * How pages are laid out on the design stage.
   * Document order still drives Code/HTML/PDF page sequence.
   */
  pageArrangement?: "vertical" | "horizontal";

  /** Which page is active in the editor. */
  activePageId: string;

  /**
   * Mirror of the active page's components (keeps existing UI/store mutations working).
   * Always kept in sync with pages[active].components.
   */
  components: BuilderComponent[];

  /** Snapshots keyed by `${region}:${language}` */
  variants: Record<VariantKey, DocumentVariant>;
}

export type TemplateCategory =
  | "email"
  | "email-tiles"
  | "email-dnd"
  | "email-dad"
  | "flyer"
  | "banner"
  | "social"
  | "infographic"
  | "html";

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  /** Gallery filter category (independent of document localization). */
  category: TemplateCategory;
  /** Solid preview swatch until real thumbnails exist */
  thumbnailColor: string;
  document: BuilderDocument;
}