/** UI leggera + widget pesanti (datatable/editor) per area/admin. */
export * from './shared-light';
export { DataTableComponent } from './datatable.component';
export type { DtColumn } from './datatable.component';
export { RichEditorComponent } from './rich-editor.component';

import { DataTableComponent } from './datatable.component';
import { RichEditorComponent } from './rich-editor.component';
import { PUBLIC_SHARED } from './shared-light';

export const SHARED = [...PUBLIC_SHARED, DataTableComponent, RichEditorComponent];
