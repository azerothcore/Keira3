import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FieldSearchComponent } from '@keira/shared/base-editor-components';
import { SidebarComponent } from './sidebar/sidebar.component';
import { SidebarService } from './sidebar/sidebar.service';

@Component({
  selector: 'keira-main-window',
  templateUrl: './main-window.component.html',
  styleUrls: ['./main-window.component.scss'],
  imports: [SidebarComponent, RouterOutlet, FieldSearchComponent],
})
export class MainWindowComponent {
  readonly sidebarService = inject(SidebarService);
}
