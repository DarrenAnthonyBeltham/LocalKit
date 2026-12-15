export type FormFieldKind =
  | 'text'
  | 'textarea'
  | 'checkbox'
  | 'radio'
  | 'select'
  | 'signature'
  | 'image';

export type FieldSource = 'acroform' | 'detected' | 'manual';

export type FieldTextAlign = 'left' | 'center' | 'right';

export type ImageFitMode = 'cover' | 'contain';

export interface DetectedFormField {
  id: string;
  pageIndex: number;
  kind: FormFieldKind;
  source: FieldSource;
  label: string;
  acroName?: string;
  groupName?: string;
  radioValue?: string;
  options?: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize?: number;
  autoFit?: boolean;
  textAlign?: FieldTextAlign;
  imageFit?: ImageFitMode;
  readOnly?: boolean;
}

export type FieldValueMap = Record<string, string | boolean>;

export interface AutoFillProfile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  portfolio: string;
  currentRole: string;
}

export type StageInteractionMode =
  | 'fill'
  | 'add-text'
  | 'add-checkbox'
  | 'add-date'
  | 'add-signature'
  | 'add-image';

export interface ImageAsset {
  id: string;
  bytes: Uint8Array;
  format: 'png' | 'jpg';
  previewUrl: string;
  aspectRatio: number;
}

export type SignatureAsset = ImageAsset;

export function getFieldValueKey(field: DetectedFormField): string {
  if (field.kind === 'radio' && field.groupName) {
    return field.groupName;
  }
  return field.acroName || field.id;
}
