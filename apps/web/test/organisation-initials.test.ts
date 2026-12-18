import { describe, expect, it } from 'vitest';
import {
  initialsFrom,
  organisationInitials,
} from '../lib/i18n/initials';

/**
 * 🔴 A COMPANY'S MONOGRAM COMES FROM THE WORD THAT DISTINGUISHES IT — message 75 row 5.
 *
 * Found by READING message 75 row 2's capture, which is the only place it could be found:
 * `/insurers/[id]` rendered the first two characters of «شركة اليرموك للتأمين» and every
 * assertion on that screen passed, because the monogram was exactly what the code said.
 */
describe('organisationInitials', () => {
  it('🔴 skips the generic opener, so two companies do not share a monogram', () => {
    /*
     * THE DEFECT, STATED AS A TEST. `.slice(0, 2)` gave «شر» for BOTH of these — and for every
     * other company in the directory named «شركة …». A mark whose job is to tell records apart
     * told none of them apart.
     */
    const a = organisationInitials('شركة اليرموك للتأمين');
    const b = organisationInitials('شركة الشرق الأوسط للتأمين');
    expect(a).not.toBe(b);
    expect(a).not.toBe('شر');
    expect(b).not.toBe('شر');
  });

  it('⚠️ and the ENGLISH generics too, which is the same name in the other language', () => {
    // ⚠️ «Pe», not «P»: one distinguishing word gives TWO letters, which the case below
    //    states. My first assertion here said «P» and the function was right.
    expect(organisationInitials('The Petra Insurance Company')).toBe('Pe');
    expect(organisationInitials('Petra Trading Co.')).toBe('PT');
  });

  it('⛔ a person keeps first-token + last-token, which is a DIFFERENT question', () => {
    /*
     * `initialsFrom` is the navbar's and is right as it stands: «أحمد الهاشمي» → «أا». ⛔ The
     * two functions are not merged, because for a COMPANY both ends are usually generic and
     * the distinguishing word is precisely the one first+last skips.
     */
    expect(initialsFrom('أحمد الهاشمي')).toBe('أا');
    expect(initialsFrom('Branch Manager')).toBe('BM');
  });

  it('⚠️ an all-generic name still gets a mark rather than an empty circle', () => {
    // «شركة التأمين» is every word generic. ⛔ A blank monogram is worse than a repeated one.
    expect(organisationInitials('شركة التأمين')).not.toBe('');
  });

  it('⚠️ one distinguishing word gives two letters, not one', () => {
    // A single letter in a circle is barely a mark.
    expect(organisationInitials('شركة اليرموك')).toHaveLength(2);
  });

  it('🔴 the Arabic definite article is not a distinguishing letter', () => {
    /*
     * THE SECOND READING OF THE SAME CAPTURE. Stripping «شركة» left «اليرموك» and the monogram
     * became «ال» — shared by «الشرق», «الأهلية», «الوطنية» and most Arabic company names,
     * because the article is how they are written. ⛔ Half-fixed is still collided.
     */
    expect(organisationInitials('شركة اليرموك للتأمين')).toBe('ير');
    expect(organisationInitials('شركة الشرق الأوسط للتأمين')).not.toBe(
      organisationInitials('شركة اليرموك للتأمين'),
    );
  });

  it('⛔ and an empty name is still empty — no invented mark', () => {
    expect(organisationInitials('   ')).toBe('');
  });
});
