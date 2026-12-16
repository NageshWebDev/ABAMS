"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const pages: { title: string; body: ReactNode }[] = [
  {
    title: "Shared project tree",
    body: (
      <>
        <p>
          Work is organized as projects and nested folders. Projects created by
          an admin are visible to every signed-in user. Users add and edit
          assets inside that structure. Only an admin can create projects, add
          folders, or rename and delete the tree.
        </p>
        <ul>
          <li>Projects, nested folders, and a breadcrumb trail</li>
          <li>
            Each asset is a package with a preview, type, folder, status, and
            the files asset.html, asset.json, and metadata.json
          </li>
          <li>Open an asset in the builder from the project view</li>
          <li>Edit metadata from the project view without opening the canvas</li>
          <li>Download a package file from the project view</li>
        </ul>
      </>
    ),
  },
  {
    title: "Asset builder",
    body: (
      <>
        <p>
          A new asset starts from a predefined type. Each type opens a canvas
          at a default size. The user places content by drag and drop, then
          saves, adds metadata, and exports.
        </p>
        <ul>
          <li>Email, 600 × 900</li>
          <li>Flyer, 1080 × 1350</li>
          <li>Banner, 1200 × 400</li>
          <li>Social card, 1200 × 630</li>
          <li>Infographic, 800 × 2000</li>
          <li>HTML, 600 × 600</li>
        </ul>
        <h3>On the canvas</h3>
        <ul>
          <li>Drag and drop text, images, logos, buttons, and shapes</li>
          <li>
            Layers list, and a properties panel for position, size, type, fill,
            image, and stacking order
          </li>
          <li>Canvas background color, including transparent</li>
          <li>
            Design, Code, and Preview. Code is an HTML editor that can be
            switched back to the canvas
          </li>
          <li>
            Multiple pages: add, duplicate, remove, and arrange them vertically
            or horizontally
          </li>
          <li>Undo, redo, zoom, pan, and fit to screen</li>
          <li>Save, Save and exit, and Exit back to the project</li>
        </ul>
        <h3>Metadata</h3>
        <p>
          Metadata can be edited in the builder or from the project page. It
          covers title, description, tags, business unit, vertical, solution,
          persona, content theme, language, GEO, country, usage rights,
          expiration date, and co-branded or campaign flags. Changing the title
          also renames the package.
        </p>
        <h3>Export</h3>
        <ul>
          <li>PNG, JPG, PDF, HTML, and JSON</li>
          <li>Choose which pages to include when the asset has more than one</li>
          <li>Export for AI, a package meant for handoff to another tool</li>
        </ul>
      </>
    ),
  },
  {
    title: "Source folder",
    body: (
      <>
        <p>
          A source folder holds the shared ingredients for the assets beside
          it. A campaign such as AURA 3.0 can have one source folder and five
          assets in the same parent folder. Every one of those assets reads the
          same colors, images, fonts, and logos. There is one source folder per
          parent folder. It is not nested, and it is not an asset.
        </p>
        <ul>
          <li>Color palette, with a visual picker and named swatches</li>
          <li>Fonts, by name, with an optional web-font link</li>
          <li>Images, stored as CDN links</li>
          <li>
            Logos, stored as CDN links. New logos are added in the source
            folder. The builder can place them on the canvas
          </li>
          <li>Download the source folder as a zip</li>
        </ul>
        <p>
          Colors are available on email and non-email assets. Fonts and logos
          are for non-email canvases.
        </p>
      </>
    ),
  },
  {
    title: "Comments",
    body: (
      <>
        <p>
          Review happens on the canvas, in the same style as Figma. Pins are
          stored on the asset, so the rest of the team sees the same thread.
        </p>
        <ul>
          <li>Drop a numbered pin on the artboard</li>
          <li>Reply in a thread</li>
          <li>Resolve and reopen a pin</li>
          <li>Edit or delete a comment</li>
          <li>React with an emoji</li>
          <li>Reload the latest comments</li>
        </ul>
      </>
    ),
  },
  {
    title: "Email",
    body: (
      <>
        <p>
          Email is a full asset type. Three additional email modes are marked
          beta.
        </p>
        <h3>Email</h3>
        <p>Build a responsive email from blocks.</p>
        <ul>
          <li>Structure: header, hero, footer</li>
          <li>Content: text, image, button, accent</li>
          <li>Commerce: product row</li>
          <li>Cards and columns</li>
          <li>Spacing: divider, spacer</li>
        </ul>
        <h3>Beta modes</h3>
        <ul>
          <li>
            Email tiles: split the layout into rows, columns, and stacks, then
            fill each tile. Includes block templates, an icon library, and
            stacking columns on mobile
          </li>
          <li>
            Simple email: drop content into an email and place it around other
            content
          </li>
          <li>
            Email DAD: place a wireframe on the canvas and export it as an
            Outlook table
          </li>
        </ul>
        <h3>Email output</h3>
        <ul>
          <li>Copy for Gmail</li>
          <li>Copy HTML source</li>
          <li>Download .eml as a table, or as a single image</li>
          <li>Send the email</li>
        </ul>
      </>
    ),
  },
];

export default function FeaturesPage() {
  const [index, setIndex] = useState(0);
  const articleRef = useRef<HTMLElement>(null);
  const page = pages[index];
  const atStart = index === 0;
  const atEnd = index === pages.length - 1;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        setIndex((current) => Math.min(pages.length - 1, current + 1));
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        setIndex((current) => Math.max(0, current - 1));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    articleRef.current?.scrollTo({ top: 0 });
  }, [index]);

  return (
    <div className="builder-stage flex h-full min-h-0 flex-col text-app-fg">
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-8 py-8">
        <header className="shrink-0 border-b border-app-border pb-5">
          <h1 className="text-2xl font-semibold tracking-tight">Features</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-app-muted-fg">
            Asset Builder is a shared workspace for marketing creatives. An
            admin sets up the folder tree. The team builds assets in that tree,
            draws from one source library, reviews them with comments, and
            exports the finished files.
          </p>
        </header>

        <article
          ref={articleRef}
          className="thin-scroll min-h-0 flex-1 overflow-y-auto py-6 [&_h3]:mt-5 [&_h3]:text-[15px] [&_h3]:font-semibold [&_li]:leading-relaxed [&_p]:text-[15px] [&_p]:leading-relaxed [&_p]:text-app-fg-secondary [&_p+p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_ul]:text-[15px] [&_ul]:text-app-fg-secondary"
        >
          <h2 className="text-lg font-semibold">
            {index + 1}. {page.title}
          </h2>
          <div className="mt-3">{page.body}</div>
        </article>

        <nav
          aria-label="Feature pages"
          className="flex shrink-0 items-center justify-between gap-3 border-t border-app-border pt-4"
        >
          <button
            type="button"
            disabled={atStart}
            onClick={() => setIndex((current) => current - 1)}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-app-border bg-app-surface px-3 text-[13px] font-medium text-app-fg hover:bg-app-hover disabled:cursor-default disabled:opacity-40"
          >
            <ChevronLeft size={15} />
            Previous
          </button>

          <div className="flex items-center gap-1.5">
            {pages.map((entry, pageIndex) => {
              const active = pageIndex === index;
              return (
                <button
                  key={entry.title}
                  type="button"
                  aria-label={entry.title}
                  aria-current={active ? "page" : undefined}
                  title={entry.title}
                  onClick={() => setIndex(pageIndex)}
                  className={`h-8 min-w-8 rounded-full px-2 text-[13px] font-medium ${
                    active
                      ? "bg-app-accent text-app-accent-fg"
                      : "text-app-muted-fg hover:bg-app-hover hover:text-app-fg"
                  }`}
                >
                  {pageIndex + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={atEnd}
            onClick={() => setIndex((current) => current + 1)}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-app-border bg-app-surface px-3 text-[13px] font-medium text-app-fg hover:bg-app-hover disabled:cursor-default disabled:opacity-40"
          >
            Next
            <ChevronRight size={15} />
          </button>
        </nav>
      </div>
    </div>
  );
}
