import { describe, expect, it } from 'vitest';
import { insuranceLineGroupName } from './insurance-line-names';

describe('insuranceLineGroupName', () => {
  const motor = {
    nameEn: 'Motor Comprehensive',
    nameAr: 'تأمين المركبات الشامل',
  };

  it('two texts of one line are one group', () => {
    const names = ['Motor Fleet', 'Motor Comprehensive'].map((insuranceLine) =>
      insuranceLineGroupName({
        insuranceLine,
        insuranceLine_managed: motor,
        officeInsuranceLine: null,
      }),
    );
    expect(new Set(names)).toEqual(new Set(['Motor Comprehensive']));
  });

  it("an office's own line goes by the office's name", () => {
    expect(
      insuranceLineGroupName({
        insuranceLine: 'Motor',
        insuranceLine_managed: motor,
        officeInsuranceLine: { nameEn: 'Our motor', nameAr: 'مركباتنا' },
      }),
    ).toBe('Our motor');
  });

  it('a row that names no line keeps what it stored', () => {
    expect(
      insuranceLineGroupName({
        insuranceLine: 'Marine Hull',
        insuranceLine_managed: null,
        officeInsuranceLine: null,
      }),
    ).toBe('Marine Hull');
  });
});
