/** What the assistant's "⋯" menu can offer (shared by the iOS menu and the fallback). */
export type AssistantMenuProps = {
  /** The open conversation has messages and isn't saved yet. */
  canSave: boolean;
  /** The open conversation has messages. */
  canClear: boolean;
  /** At least one conversation is saved. */
  hasSaved: boolean;
  onSave: () => void;
  onOpenSaved: () => void;
  onClear: () => void;
};

/** Whether the "⋯" menu has anything to offer (otherwise the button isn't shown). */
export const hasMenuItems = ({ canSave, canClear, hasSaved }: AssistantMenuProps) => canSave || canClear || hasSaved;
