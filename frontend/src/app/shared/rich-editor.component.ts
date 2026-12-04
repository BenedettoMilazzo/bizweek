import {
  Component, ElementRef, forwardRef, Input, OnDestroy, OnInit, ViewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { LucideAngularModule } from 'lucide-angular';

/**
 * Editor testuale semplice (grassetto, corsivo, elenchi, link) basato su TipTap.
 * Valore ngModel: HTML stringa.
 */
@Component({
  selector: 'ins-rich-editor',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => RichEditorComponent),
    multi: true,
  }],
  styles: [`
    .re {
      border: 1px solid #E2E8F0; border-radius: .85rem; background: #fff; overflow: hidden;
      transition: border-color .15s, box-shadow .15s;
    }
    .re:focus-within {
      border-color: rgba(79,70,229,.45);
      box-shadow: 0 0 0 3px rgba(79,70,229,.12);
    }
    .re.is-invalid { border-color: #EF4444; }
    .re-toolbar {
      display: flex; flex-wrap: wrap; gap: .25rem; padding: .4rem .5rem;
      background: #F8FAFC; border-bottom: 1px solid #E2E8F0;
    }
    .re-toolbar button {
      width: 32px; height: 32px; border: 0; border-radius: .55rem; background: transparent;
      color: #475569; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .re-toolbar button:hover { background: #EEF2FF; color: #4F46E5; }
    .re-toolbar button.on { background: #EEF2FF; color: #4338CA; }
    .re-toolbar button:disabled { opacity: .4; cursor: not-allowed; }
    .re-sep { width: 1px; align-self: stretch; background: #E2E8F0; margin: .2rem .3rem; }
    .re-body { min-height: 120px; }
    .re-body.sm { min-height: 80px; }
    .re-body.lg { min-height: 220px; }
    :host ::ng-deep .ProseMirror {
      outline: none; padding: .75rem .9rem; min-height: inherit;
      font-size: .95rem; line-height: 1.55; color: #0F172A;
    }
    :host ::ng-deep .ProseMirror p { margin: 0 0 .65rem; }
    :host ::ng-deep .ProseMirror p:last-child { margin-bottom: 0; }
    :host ::ng-deep .ProseMirror ul, :host ::ng-deep .ProseMirror ol { padding-left: 1.25rem; margin: 0 0 .65rem; }
    :host ::ng-deep .ProseMirror a { color: #4F46E5; text-decoration: underline; }
    :host ::ng-deep .ProseMirror p.is-editor-empty:first-child::before {
      content: attr(data-placeholder); float: left; color: #94A3B8; pointer-events: none; height: 0;
    }
  `],
  template: `
  <div class="re" [class.is-invalid]="invalid">
    <div class="re-toolbar" *ngIf="!disabled">
      <button type="button" title="Grassetto" [class.on]="isActive('bold')" (click)="run('toggleBold')" [disabled]="disabled">
        <lucide-icon name="bold" [size]="15"></lucide-icon>
      </button>
      <button type="button" title="Corsivo" [class.on]="isActive('italic')" (click)="run('toggleItalic')" [disabled]="disabled">
        <lucide-icon name="italic" [size]="15"></lucide-icon>
      </button>
      <span class="re-sep"></span>
      <button type="button" title="Elenco puntato" [class.on]="isActive('bulletList')" (click)="run('toggleBulletList')" [disabled]="disabled">
        <lucide-icon name="list" [size]="15"></lucide-icon>
      </button>
      <button type="button" title="Elenco numerato" [class.on]="isActive('orderedList')" (click)="run('toggleOrderedList')" [disabled]="disabled">
        <lucide-icon name="list-ordered" [size]="15"></lucide-icon>
      </button>
      <span class="re-sep"></span>
      <button type="button" title="Link" [class.on]="isActive('link')" (click)="setLink()" [disabled]="disabled">
        <lucide-icon name="link" [size]="15"></lucide-icon>
      </button>
      <button type="button" title="Rimuovi link" (click)="run('unsetLink')" [disabled]="disabled || !isActive('link')">
        <lucide-icon name="unlink" [size]="15"></lucide-icon>
      </button>
    </div>
    <div #host class="re-body" [class.sm]="size === 'sm'" [class.lg]="size === 'lg'"></div>
  </div>
  `,
})
export class RichEditorComponent implements OnInit, OnDestroy, ControlValueAccessor {
  @ViewChild('host', { static: true }) host!: ElementRef<HTMLDivElement>;
  @Input() placeholder = 'Scrivi…';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Input() invalid = false;
  /** plain = testo con newline (compat markdown CMS); html = HTML (default). */
  @Input() output: 'html' | 'plain' = 'html';

  disabled = false;
  private editor: Editor | null = null;
  private value = '';
  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};
  private syncing = false;

  ngOnInit() {
    this.editor = new Editor({
      element: this.host.nativeElement,
      extensions: [
        // StarterKit 3.x include gia' Link: disabilitarlo evita il warning "Duplicate extension names: ['link']".
        StarterKit.configure({ heading: false, codeBlock: false, code: false, blockquote: false, horizontalRule: false, link: false }),
        Link.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
        Placeholder.configure({ placeholder: this.placeholder }),
      ],
      content: this.toEditorContent(this.value),
      editable: !this.disabled,
      onUpdate: ({ editor }) => {
        if (this.syncing) { return; }
        const next = this.fromEditor(editor);
        this.value = next;
        this.onChange(next);
      },
      onBlur: () => this.onTouched(),
      onSelectionUpdate: () => { /* refresh toolbar bindings via CD */ },
    });
  }

  ngOnDestroy() {
    this.editor?.destroy();
    this.editor = null;
  }

  writeValue(v: string | null): void {
    const next = v == null ? '' : String(v);
    this.value = next;
    if (!this.editor) { return; }
    const cur = this.fromEditor(this.editor);
    if (cur === next) { return; }
    this.syncing = true;
    this.editor.commands.setContent(this.toEditorContent(next), { emitUpdate: false });
    this.syncing = false;
  }

  registerOnChange(fn: (v: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    this.editor?.setEditable(!isDisabled);
  }

  isActive(name: string): boolean {
    return !!this.editor?.isActive(name);
  }

  run(cmd: string) {
    if (!this.editor) { return; }
    const chain = this.editor.chain().focus();
    (chain as any)[cmd]().run();
  }

  setLink() {
    if (!this.editor) { return; }
    const prev = (this.editor.getAttributes('link')['href'] as string) || 'https://';
    const url = window.prompt('URL del link', prev);
    if (url === null) { return; }
    const trimmed = url.trim();
    if (!trimmed) {
      this.editor.chain().focus().unsetLink().run();
      return;
    }
    this.editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
  }

  private toEditorContent(v: string): string {
    if (!v) { return ''; }
    if (this.output === 'html') {
      return /<[a-z][\s\S]*>/i.test(v) ? v : this.plainToHtml(v);
    }
    return this.plainToHtml(v);
  }

  private fromEditor(editor: Editor): string {
    if (this.output === 'plain') {
      return this.htmlToPlain(editor.getHTML());
    }
    const html = editor.getHTML();
    return html === '<p></p>' ? '' : html;
  }

  private plainToHtml(text: string): string {
    const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    if (!blocks.length) { return text ? `<p>${this.escape(text).replace(/\n/g, '<br>')}</p>` : ''; }
    return blocks.map(b => {
      const lines = b.split('\n');
      if (lines.every(l => /^[-*] /.test(l))) {
        return '<ul>' + lines.map(l => `<li>${this.inlineMd(l.slice(2))}</li>`).join('') + '</ul>';
      }
      if (lines.every(l => /^\d+\. /.test(l))) {
        return '<ol>' + lines.map(l => `<li>${this.inlineMd(l.replace(/^\d+\. /, ''))}</li>`).join('') + '</ol>';
      }
      return `<p>${lines.map(l => this.inlineMd(l)).join('<br>')}</p>`;
    }).join('');
  }

  private inlineMd(line: string): string {
    return this.escape(line)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
  }

  private htmlToPlain(html: string): string {
    const tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    const blocks: string[] = [];
    const walk = (el: Element) => {
      Array.from(el.childNodes).forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) { return; }
        if (!(node instanceof HTMLElement)) { return; }
        const tag = node.tagName.toLowerCase();
        if (tag === 'ul') {
          blocks.push(Array.from(node.children).map(li => '- ' + this.nodeInline(li)).join('\n'));
        } else if (tag === 'ol') {
          blocks.push(Array.from(node.children).map((li, i) => `${i + 1}. ` + this.nodeInline(li)).join('\n'));
        } else if (tag === 'p' || tag === 'div') {
          blocks.push(this.nodeInline(node));
        } else if (tag === 'br') {
          /* skip */
        } else {
          walk(node);
        }
      });
    };
    walk(tmp);
    return blocks.filter(b => b.trim()).join('\n\n');
  }

  private nodeInline(el: Element): string {
    let out = '';
    el.childNodes.forEach(n => {
      if (n.nodeType === Node.TEXT_NODE) { out += n.textContent || ''; return; }
      if (!(n instanceof HTMLElement)) { return; }
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') { out += '\n'; return; }
      if (tag === 'strong' || tag === 'b') { out += '**' + (n.textContent || '') + '**'; return; }
      if (tag === 'em' || tag === 'i') { out += '*' + (n.textContent || '') + '*'; return; }
      if (tag === 'a') {
        const href = n.getAttribute('href') || '';
        out += href ? `[${n.textContent || ''}](${href})` : (n.textContent || '');
        return;
      }
      out += this.nodeInline(n);
    });
    return out;
  }

  private escape(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
