import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { KEIRA3_REPO_URL, LATEST_RELEASE_API_URL } from '@keira/shared/constants';

import { ToastrService } from 'ngx-toastr';
import { distinctUntilChanged } from 'rxjs';
// eslint-disable-next-line @nx/enforce-module-boundaries
import packageInfo from '../../../../package.json';

import { TranslateDirective, TranslateService } from '@ngx-translate/core';

import { ConnectionWindowComponent } from '@keira/main/connection-window';
import { MainWindowComponent } from '@keira/main/main-window';
import { MysqlService, SqliteQueryService } from '@keira/shared/db-layer';
import { ElectronService } from '@keira/shared/common-services';
import { AppModeService, UnsavedWorkService } from '@keira/shared/login-config';
import { SubscriptionHandler } from '@keira/shared/utils';

@Component({
  selector: 'keira-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  imports: [ConnectionWindowComponent, MainWindowComponent, TranslateDirective],
})
export class AppComponent extends SubscriptionHandler implements OnInit {
  readonly KEIRA3_REPO_URL = KEIRA3_REPO_URL;
  showNewerVersionAlert = false;
  sqliteResult: { id: number; name: string } | undefined;

  readonly mysqlService = inject(MysqlService);
  readonly appModeService = inject(AppModeService);
  readonly toastrService = inject(ToastrService);
  private readonly sqliteQueryService = inject(SqliteQueryService);
  private readonly electronService = inject(ElectronService);
  private readonly http = inject(HttpClient);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly unsavedWorkService = inject(UnsavedWorkService);
  private readonly translateService = inject(TranslateService);

  /** Closing the window (or the browser tab) would otherwise silently discard a game client editor's unsaved work. */
  private readonly onBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (this.unsavedWorkService.hasUnsavedWork()) {
      event.preventDefault();
    }
  };

  ngOnInit(): void {
    // before the connection window renders, so a remembered offline mode never attempts the auto-connect
    if (this.appModeService.isOfflineRemembered()) {
      this.appModeService.enterOffline();
    }
    this.handleConnectionLostAlerts();
    this.handleSqliteTest();
    this.handleNewerVersionAlert();
    window.addEventListener('beforeunload', this.onBeforeUnload);
    this.sendUnsavedWorkDialogTexts();
    this.subscriptions.push(this.translateService.onLangChange.subscribe(() => this.sendUnsavedWorkDialogTexts()));
  }

  override ngOnDestroy(): void {
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    super.ngOnDestroy();
  }

  private sendUnsavedWorkDialogTexts(): void {
    if (!this.electronService.isElectron()) {
      return;
    }
    this.electronService.ipcRenderer.send('unsaved-work:dialog-texts', {
      title: this.translateService.instant('UNSAVED_WORK.DISCARD_TITLE'),
      content: this.translateService.instant('UNSAVED_WORK.DISCARD_CONTENT'),
      yes: this.translateService.instant('MODAL.YES'),
      no: this.translateService.instant('MODAL.NO'),
    });
  }

  private handleSqliteTest(): void {
    /* v8 ignore next */
    if (this.electronService.isElectron()) {
      this.subscriptions.push(
        this.sqliteQueryService
          .query<{ id: number; name: string }>('SELECT * FROM achievements WHERE id = 970', true)
          .subscribe((result) => {
            this.sqliteResult = result ? result[0] : undefined;
            this.changeDetectorRef.markForCheck();
          }),
      );
    }
  }

  private handleConnectionLostAlerts(): void {
    this.subscriptions.push(
      this.mysqlService.connectionLost$.pipe(distinctUntilChanged()).subscribe((status) => {
        if (!status) {
          this.toastrService.error('Database connection lost');
        } else {
          this.toastrService.success('Database reconnected');
        }
      }),
    );
  }

  private handleNewerVersionAlert(): void {
    this.subscriptions.push(
      this.http.get<{ tag_name: string }>(LATEST_RELEASE_API_URL).subscribe((release) => {
        const currentTag = `v${packageInfo.version}`;
        if (currentTag !== release.tag_name) {
          this.showNewerVersionAlert = true;
        }
      }),
    );
  }
}
