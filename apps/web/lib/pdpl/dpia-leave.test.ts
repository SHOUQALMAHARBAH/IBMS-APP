import { describe, expect, it } from 'vitest';
import { leavesFor, type LinkPress, type PressedLink } from './dpia-leave';

const HERE = {
  origin: 'http://office.test',
  pathname: '/dpia-assessments/dpia-1',
  search: '',
};
const press = (part: Partial<LinkPress> = {}): LinkPress => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
  ...part,
});
const link = (href: string, part: Partial<PressedLink> = {}): PressedLink => ({
  href,
  target: '',
  download: false,
  ...part,
});

describe('OWNER DECISION 242/6 — which press on a link leaves the assessment form', () => {
  it('a link of the shell leaves for its address, query and all', () => {
    expect(leavesFor(press(), link('http://office.test/customers'), HERE)).toBe(
      '/customers',
    );
    expect(
      leavesFor(
        press(),
        link('http://office.test/dpia-assessments?stage=SIGNING#top'),
        HERE,
      ),
    ).toBe('/dpia-assessments?stage=SIGNING#top');
    expect(leavesFor(press(), link('/office-staff?tab=officer'), HERE)).toBe(
      '/office-staff?tab=officer',
    );
  });

  it('the address it already stands on leaves nothing, and another query of it does', () => {
    expect(
      leavesFor(
        press(),
        link('http://office.test/dpia-assessments/dpia-1#signatures'),
        HERE,
      ),
    ).toBeNull();
    expect(
      leavesFor(
        press(),
        link('http://office.test/dpia-assessments/dpia-1?x=1'),
        HERE,
      ),
    ).toBe('/dpia-assessments/dpia-1?x=1');
  });

  it('another tab, a saved file, another site and a press somebody already answered leave nothing', () => {
    const away = link('http://office.test/customers');
    expect(leavesFor(press({ ctrlKey: true }), away, HERE)).toBeNull();
    expect(leavesFor(press({ metaKey: true }), away, HERE)).toBeNull();
    expect(leavesFor(press({ shiftKey: true }), away, HERE)).toBeNull();
    expect(leavesFor(press({ altKey: true }), away, HERE)).toBeNull();
    expect(leavesFor(press({ button: 1 }), away, HERE)).toBeNull();
    expect(leavesFor(press({ defaultPrevented: true }), away, HERE)).toBeNull();
    expect(
      leavesFor(press(), { ...away, target: '_blank' }, HERE),
    ).toBeNull();
    expect(leavesFor(press(), { ...away, target: '_self' }, HERE)).toBe(
      '/customers',
    );
    expect(leavesFor(press(), { ...away, download: true }, HERE)).toBeNull();
    expect(
      leavesFor(press(), link('https://elsewhere.test/customers'), HERE),
    ).toBeNull();
    expect(leavesFor(press(), link('mailto:someone@example.test'), HERE)).toBeNull();
  });
});
