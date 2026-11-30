import { ChangeDetectorRef, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';

import { QueryError } from 'mysql2';
import { take } from 'rxjs';
// eslint-disable-next-line @nx/enforce-module-boundaries
import packageInfo from '../../../../package.json';

import { TranslateDirective, TranslatePipe } from '@ngx-translate/core';
import { BsDropdownDirective, BsDropdownMenuDirective, BsDropdownToggleDirective } from 'ngx-bootstrap/dropdown';
import { TooltipDirective } from 'ngx-bootstrap/tooltip';

import { QueryErrorComponent } from '@keira/shared/base-editor-components';
import { ElectronService } from '@keira/shared/common-services';
import { KeiraConnectionOptions, MysqlService } from '@keira/shared/db-layer';
import { AppModeService, LoginConfigService } from '@keira/shared/login-config';
import { SwitchLanguageComponent } from '@keira/shared/switch-language';
import { ModelForm } from '@keira/shared/utils';

// mysql2's own default. An empty field would reach mysql2 as null, which turns the timeout off.
const DEFAULT_CONNECT_TIMEOUT_MS = 10000;

@Component({
  selector: 'keira-connection-window',
  templateUrl: './connection-window.component.html',
  styleUrls: ['./connection-window.component.scss'],
  imports: [
    FormsModule,
    ReactiveFormsModule,
    BsDropdownDirective,
    BsDropdownToggleDirective,
    BsDropdownMenuDirective,
    TranslateDirective,
    TranslatePipe,
    TooltipDirective,
    QueryErrorComponent,
    SwitchLanguageComponent,
  ],
})
export class ConnectionWindowComponent implements OnInit {
  private readonly mysqlService = inject(MysqlService);
  private readonly loginConfigService = inject(LoginConfigService);
  protected readonly appModeService = inject(AppModeService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly electronService = inject(ElectronService);

  private readonly IMAGES_COUNT = 11;
  readonly RANDOM_IMAGE = Math.floor(Math.random() * this.IMAGES_COUNT) + 1;
  readonly KEIRA_VERSION = packageInfo.version;
  configs: Partial<KeiraConnectionOptions>[] | undefined;
  form!: FormGroup<ModelForm<Partial<KeiraConnectionOptions>>>;
  error: QueryError | undefined;
  savePassword = true;
  rememberMe = true;
  protected readonly advancedOptionsOpen = signal(false);

  get isRecentDropdownDisabled(): boolean {
    return !this.configs || this.configs.length === 0;
  }

  ngOnInit(): void {
    this.form = new FormGroup<ModelForm<Partial<KeiraConnectionOptions>>>({
      host: new FormControl<string>('127.0.0.1') as FormControl<string>,
      port: new FormControl<number>(3306) as FormControl<number>,
      user: new FormControl<string>('acore') as FormControl<string>,
      password: new FormControl<string>('acore') as FormControl<string>,
      database: new FormControl<string>('acore_world') as FormControl<string>,
      connectTimeout: new FormControl<number>(DEFAULT_CONNECT_TIMEOUT_MS) as FormControl<number>,
      sslEnabled: new FormControl<boolean>(false) as FormControl<boolean>,
      sshEnabled: new FormControl<boolean>(false) as FormControl<boolean>,
      sshHost: new FormControl<string>('') as FormControl<string>,
      sshPort: new FormControl<number>(22) as FormControl<number>,
      sshUser: new FormControl<string>('') as FormControl<string>,
      sshPassword: new FormControl<string>('') as FormControl<string>,
      sshPrivateKey: new FormControl<string>('') as FormControl<string>,
    });

    this.configs = this.loginConfigService.getConfigs();

    if (this.configs?.length > 0) {
      // get last saved config
      const lastConfig = this.configs[this.configs.length - 1];
      this.form.patchValue(lastConfig);
      this.openAdvancedOptionsIfUsed(lastConfig);

      if (!this.form.getRawValue().password) {
        this.savePassword = false;
      }

      if (this.loginConfigService.isRememberMeEnabled() && !this.appModeService.skipAutoConnect) {
        this.onConnect();
      }
    }
  }

  loadConfig(config: Partial<KeiraConnectionOptions>): void {
    // patchValue skips missing keys, and configs saved before the timeout setting existed have none,
    // so without the fallback they would inherit the timeout of the previously loaded config
    this.form.patchValue({ ...config, connectTimeout: config.connectTimeout ?? DEFAULT_CONNECT_TIMEOUT_MS });
    this.openAdvancedOptionsIfUsed(config);
  }

  protected onAdvancedOptionsToggle(event: Event): void {
    this.advancedOptionsOpen.set((event.target as HTMLDetailsElement).open);
  }

  // a saved connection that relies on hidden settings shows them, so the user sees what's active
  private openAdvancedOptionsIfUsed(config: Partial<KeiraConnectionOptions>): void {
    const customTimeout = Number(config.connectTimeout) > 0 && config.connectTimeout !== DEFAULT_CONNECT_TIMEOUT_MS;
    if (config.sslEnabled || config.sshEnabled || customTimeout) {
      this.advancedOptionsOpen.set(true);
    }
  }

  removeAllConfigs(): void {
    this.loginConfigService.removeAllConfigs();
    this.configs = [];
    this.form.reset();
  }

  onPrivateKeyFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      const keyContent = this.electronService.fs.readFileSync(this.electronService.webUtils.getPathForFile(file), 'utf8');
      this.form.get('sshPrivateKey')?.setValue(keyContent);
    }
  }

  onConnect(): void {
    if (!(Number(this.form.getRawValue().connectTimeout) > 0)) {
      this.form.patchValue({ connectTimeout: DEFAULT_CONNECT_TIMEOUT_MS });
    }

    const connectionConfig = this.form.getRawValue();

    // Add SSL configuration if SSL is enabled
    if (this.form.getRawValue().sslEnabled) {
      connectionConfig.ssl = {
        rejectUnauthorized: false, // Allow self-signed certificates
      };
    }

    // Deliberately not in `subscriptions`: choosing offline mode while this connection is pending unmounts the
    // component, but the connection still opens, and its result must land (a connection wins over offline mode).
    // take(1): nothing unsubscribes this, so it stays bounded to one result whatever connect() does
    this.mysqlService
      .connect(connectionConfig)
      .pipe(take(1))
      .subscribe({
        next: () => {
          const newConfig = this.form.getRawValue();
          if (!this.savePassword) {
            newConfig.password = '';
          }

          // first: saving can throw (btoa on a non-Latin-1 password), which must not leave a live connection in offline mode
          this.appModeService.onConnected();
          this.loginConfigService.saveRememberPreference(this.rememberMe);
          this.loginConfigService.saveNewConfig(newConfig);
          this.error = undefined;
          this.changeDetectorRef.markForCheck();
        },
        error: (error: QueryError) => {
          this.error = error;
          this.changeDetectorRef.markForCheck();
        },
      });
  }
}
