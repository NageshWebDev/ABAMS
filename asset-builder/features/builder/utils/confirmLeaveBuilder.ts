import { flushCodeModeToDocument } from "../codeModeBridge";
import { useBuilderStore } from "../store/builderStore";
import { saveCurrentDocumentToLibrary } from "../store/savedDocumentsStore";
import { appAlert, appConfirmLeave } from "../store/uiDialogStore";
import { isBuilderDocumentDirty } from "./unsavedChanges";

/**
 * If the builder has unsaved library changes, ask save / discard / stay.
 * Returns true when navigation (or reset) may proceed.
 */
export async function confirmLeaveBuilder(options?: {
  /** Reset working canvas after a successful leave (e.g. open create picker). */
  resetOnLeave?: boolean;
}): Promise<boolean> {
  if (!isBuilderDocumentDirty()) {
    if (options?.resetOnLeave) {
      useBuilderStore.getState().resetBuilder();
    }
    return true;
  }

  const choice = await appConfirmLeave(
    "You have unsaved changes on this asset. Save them to Assets before leaving?",
    {
      title: "Unsaved changes",
      saveLabel: "Save and leave",
      discardLabel: "Leave without saving",
      cancelLabel: "Stay",
    }
  );

  if (choice === "cancel") return false;

  if (choice === "save") {
    const editorMode = useBuilderStore.getState().editorMode;
    if (editorMode === "code") {
      const result = flushCodeModeToDocument();
      if (!result.ok) {
        await appAlert(
          "Cannot save — fix HTML errors in Code mode first.",
          "Save"
        );
        return false;
      }
    }

    const saved = saveCurrentDocumentToLibrary(
      useBuilderStore.getState().document
    );
    if (saved.id !== useBuilderStore.getState().document.id) {
      useBuilderStore.setState((state) => ({
        document: { ...state.document, id: saved.id },
      }));
    }
  }

  if (options?.resetOnLeave) {
    useBuilderStore.getState().resetBuilder();
  }

  return true;
}
