"use client";

import dynamic from "next/dynamic";

import { CommentPinsProvider } from "../comments/CommentPinsProvider";
import AssetMetadataDrawer from "./AssetMetadataDrawer";
import BuilderCanvas from "./BuilderCanvas";
import { CommentPanel } from "./CommentPanel";
import BuilderSidebar from "./BuilderSidebar";
import EditorToolbar from "./EditorToolbar";
import EmailBlockInspector from "./EmailBlockInspector";
import EmailDesignCanvas from "./EmailDesignCanvas";
import EmailSidebar from "./EmailSidebar";
import EmailTilesCanvas from "./EmailTilesCanvas";
import EmailDndEditor from "./EmailDndEditor";
import EmailDadCanvas from "./EmailDadCanvas";
import { InspectorPanel } from "./InspectorPanel";
import SourceFontStyles from "./SourceFontStyles";

import { useBuilderStore } from "../store/builderStore";
import { documentUsesEmailBlocks } from "../utils/emailBlocks";
import { documentUsesEmailTiles } from "../utils/emailTiles";
import { documentUsesEmailDnd } from "../utils/emailDnd";
import { documentUsesEmailDad } from "../utils/emailDad";

const CodeModePanel = dynamic(() => import("./CodeModePanel"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-app-bg text-sm text-app-muted-fg">
      Loading code editor…
    </div>
  ),
});

export default function Builder() {
  const previewMode = useBuilderStore((state) => state.previewMode);
  const commentMode = useBuilderStore((state) => state.commentMode);
  const editorMode = useBuilderStore((state) => state.editorMode);
  const document = useBuilderStore((state) => state.document);
  const isCode = editorMode === "code" && !previewMode;
  const isEmailBlocks = documentUsesEmailBlocks(document);
  const isEmailTiles = documentUsesEmailTiles(document);
  const isEmailDnd = documentUsesEmailDnd(document);
  const isEmailDad = documentUsesEmailDad(document);

  return (
    <div className="builder-shell flex h-full w-full min-w-0 overflow-hidden bg-app-bg text-app-fg">
      <CommentPinsProvider>
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-app-surface">
        <EditorToolbar />

        <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
          {isCode ? (
            <CodeModePanel key={`code-${document.id}-${document.activePageId}`} />
          ) : isEmailDad ? (
            <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
              <EmailDadCanvas />
            </div>
          ) : isEmailDnd ? (
            <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
              <EmailDndEditor />
            </div>
          ) : isEmailTiles ? (
            <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
              <EmailTilesCanvas />
            </div>
          ) : isEmailBlocks ? (
            <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
              <EmailDesignCanvas />
              {!previewMode && <EmailSidebar />}
              {!previewMode && <EmailBlockInspector />}
            </div>
          ) : (
            <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
              <SourceFontStyles />
              <BuilderCanvas />
              {!previewMode && <BuilderSidebar />}
              {!previewMode && <InspectorPanel />}
            </div>
          )}
          {!previewMode && <AssetMetadataDrawer />}
          {commentMode ? <CommentPanel /> : null}
        </div>
        </main>
      </CommentPinsProvider>
    </div>
  );
}
