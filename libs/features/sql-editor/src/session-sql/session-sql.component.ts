import { Component, computed, inject } from '@angular/core';
import { SessionSqlService } from '@keira/shared/common-services';
import { TranslatePipe } from '@ngx-translate/core';
import { ClipboardService } from 'ngx-clipboard';
import { HighlightjsWrapperComponent } from '@keira/shared/base-editor-components';
import { TooltipDirective } from 'ngx-bootstrap/tooltip';

@Component({
  selector: 'keira-session-sql',
  templateUrl: './session-sql.component.html',
  imports: [TranslatePipe, HighlightjsWrapperComponent, TooltipDirective],
})
export class SessionSqlComponent {
  protected readonly service = inject(SessionSqlService);
  private readonly clipboardService = inject(ClipboardService);

  protected readonly entries = this.service.entries;

  protected readonly combinedQuery = computed<string>(() =>
    this.entries()
      .map((entry) => (entry.query.trimEnd().endsWith(';') ? entry.query : `${entry.query};`))
      .join('\n'),
  );

  protected remove(index: number): void {
    this.service.remove(index);
  }

  protected clear(): void {
    this.service.clear();
  }

  protected copyAll(): void {
    this.clipboardService.copyFromContent(this.combinedQuery());
  }

  protected saveAllAsSql(): void {
    const url = URL.createObjectURL(new Blob([this.combinedQuery()], { type: 'application/sql' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'session.sql';
    link.click();
    URL.revokeObjectURL(url);
  }
}
