import type { ReactNode } from 'react';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

export type Notice = { kind: 'ok' | 'err'; text: string };
export const noNotice: Notice = { kind: 'ok', text: '' };

export function Msg({ notice }: { notice: Notice }) {
  return notice.text ? <p className={'msg ' + notice.kind} role="status">{notice.text}</p> : null;
}
