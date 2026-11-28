import { Service, inject } from '@angular/core';
import { CREATURE_ID, CREATURE_TEXT_TABLE, CreatureText, EXTRA_ID, TEXT_ID } from '@keira/shared/acore-world-model';
import { MultiRowEditorService } from '@keira/shared/base-abstract-classes';
import { CreatureHandlerService } from '../creature-handler.service';
import { BroadcastTextRow } from './broadcast-text-browser/broadcast-text-browser.model';

const CREATURE_TEXT_COMMENT_MAX_LENGTH = 255;

@Service()
export class CreatureTextService extends MultiRowEditorService<CreatureText> {
  protected override readonly handlerService = inject(CreatureHandlerService);
  protected override readonly _entityClass = CreatureText;
  protected override readonly _entityTable = CREATURE_TEXT_TABLE;
  protected override readonly _entityIdField = CREATURE_ID;
  protected override readonly _entitySecondIdField = TEXT_ID;
  protected override readonly _entityExtraIdField = EXTRA_ID;

  constructor() {
    super();
    this.init();
  }

  /**
   * A creature_text GroupID is one "line" the creature can say, and the IDs inside it are the
   * interchangeable variants of that line. Duplicating therefore adds another variant to the same
   * group, while adding a brand new row (see `assignNewRowIds`) starts a new group instead.
   */
  protected override assignDuplicatedRowIds(newRow: CreatureText): void {
    newRow.ID = this.getNextIdOfGroup(newRow.GroupID);
  }

  /**
   * Fills the selected row from a broadcast_text: both rows describe the same spoken line, so its
   * id, its language and its wording belong together and are always copied as one. The wording also
   * becomes the comment, so the row stays recognisable in the table and in the generated SQL.
   * `creature_text.comment` is a varchar(255) while broadcast texts can be longer, so the comment is
   * cut to fit (the Text column keeps the whole wording), or strict mode would reject the INSERT.
   * Both wordings are nullable columns, so the text can be null at runtime despite its type.
   */
  applyBroadcastText({ ID, LanguageID, Text }: BroadcastTextRow): void {
    if (!this.hasSelectedRow()) {
      return;
    }

    this._form.markAsDirty();
    this._form.patchValue({
      BroadcastTextId: ID,
      Language: LanguageID,
      Text,
      comment: Text?.slice(0, CREATURE_TEXT_COMMENT_MAX_LENGTH) ?? null,
    });
  }

  private getNextIdOfGroup(groupId: number): number {
    let maxId = -1;

    for (const row of this._newRows) {
      if (Number(row.GroupID) === Number(groupId)) {
        maxId = Math.max(maxId, Number(row.ID));
      }
    }

    return maxId + 1;
  }
}
