import { describe, expect, it } from 'vitest';
import papan from '../../content/dialogs/papan.json';
import { advance, bookOf, choicesOf, choose, fillVars, fullText, moveChoice, playerFace, speechOf, startDialog, tick } from './logic';
import { dialogFileSchema, type Dialog } from './schema';

const book = bookOf([dialogFileSchema.parse(papan)]);
const vars = { player: 'Pemain A' };

describe('skema dialog', () => {
  it('menolak pilihan > 4, pilihan bukan di baris terakhir, dan id ganda', () => {
    const choices = Array.from({ length: 5 }, (_, i) => ({ text: String(i) }));
    expect(dialogFileSchema.safeParse([{ id: 'a', lines: [{ choices }] }]).success).toBe(false);
    expect(dialogFileSchema.safeParse([{ id: 'a', lines: [{ choices: [{ text: 'x' }] }, { speaker: 'b', text: 'y' }] }]).success).toBe(
      false,
    );
    expect(
      dialogFileSchema.safeParse([
        { id: 'a', lines: [{ speaker: 'b', text: 'y' }] },
        { id: 'a', lines: [{ speaker: 'b', text: 'y' }] },
      ]).success,
    ).toBe(false);
  });
});

describe('alur dialog', () => {
  it('teks muncul huruf demi huruf sesuai kecepatan', () => {
    let s = startDialog(book, 'board_kebun_warga', vars);
    if (!s) throw new Error('dialog tidak ada');
    expect(s.shown).toBe(0);
    s = tick(book, s, 0.5, 40);
    expect(Math.floor(s.shown)).toBe(20);
    s = tick(book, s, 100, 40);
    expect(s.shown).toBe(fullText(book, s).length);
  });

  it('E pertama mempercepat teks, E kedua lanjut baris & mencatat log', () => {
    let s = startDialog(book, 'board_kebun_warga', vars);
    if (!s) throw new Error('dialog tidak ada');
    s = advance(book, s).state;
    expect(s.shown).toBe(fullText(book, s).length);
    expect(s.line).toBe(0);
    s = advance(book, s).state;
    expect(s.line).toBe(1);
    expect(s.shown).toBe(0);
    expect(s.log).toHaveLength(1);
    expect(s.log[0]?.speaker).toBe('papan');
  });

  it('pilihan bisa digeser melingkar dan dipilih; next membuka dialog lanjutan dengan variabel', () => {
    let s = startDialog(book, 'board_kebun_warga', vars);
    if (!s) throw new Error('dialog tidak ada');
    for (let i = 0; i < 4; i++) s = advance(book, s).state;
    expect(choicesOf(book, s)).toHaveLength(3);
    s = moveChoice(book, s, -1);
    expect(s.choice).toBe(2);
    s = moveChoice(book, s, 1);
    expect(s.choice).toBe(0);
    const { state, picked } = choose(book, s, 0);
    expect(picked?.next).toBe('board_kebun_warga_siap');
    expect(state.dialogId).toBe('board_kebun_warga_siap');
    expect(fullText(book, state)).toBe('Hatur nuhun, Pemain A! Kebunnya pasti makin subur.');
    expect(state.log.at(-1)).toEqual({ speaker: 'player', text: 'Siap, nanti aku bantu siram!' });
    const end = advance(book, advance(book, state).state).state;
    expect(end.done).toBe(true);
  });

  it('pilihan tanpa next menutup dialog', () => {
    let s = startDialog(book, 'board_kebun_warga', vars);
    if (!s) throw new Error('dialog tidak ada');
    for (let i = 0; i < 4; i++) s = advance(book, s).state;
    expect(choose(book, s, 2).state.done).toBe(true);
  });

  it('dialog yang tidak ada = null; variabel tak dikenal dibiarkan', () => {
    expect(startDialog(book, 'tidak_ada')).toBeNull();
    expect(fillVars('Halo {player} & {partner}', vars)).toBe('Halo Pemain A & {partner}');
  });

  it('semua next di konten menunjuk dialog yang ada', () => {
    const missing = [...book.values()].flatMap((d: Dialog) =>
      d.lines.flatMap((l) => ('choices' in l ? l.choices.map((c) => c.next).filter((n): n is string => !!n && !book.has(n)) : [])),
    );
    expect(missing).toEqual([]);
  });
});

describe('wajah pemain saat dialog (P1B-08c1)', () => {
  const talk = bookOf([
    [
      {
        id: 'ngobrol',
        lines: [
          { speaker: 'player', text: 'Wah, kaget aku!', mood: 'surprised' },
          { speaker: 'papan', text: 'Hehe.' },
          { choices: [{ text: 'Makasih ya', mood: 'smile' }, { text: 'Hmm' }] },
        ],
      },
    ] satisfies Dialog[],
  ]);

  it('baris pemain: mulut bergerak selama teks berjalan dengan ekspresi barisnya', () => {
    const s = startDialog(talk, 'ngobrol');
    expect(s).not.toBeNull();
    if (!s) return;
    expect(playerFace(talk, s, null)).toEqual({ mood: 'surprised', talking: true });
    const typed = tick(talk, s, 10, 30);
    expect(playerFace(talk, typed, null)).toEqual({ mood: 'surprised', talking: false });
    const other = advance(talk, typed).state;
    expect(playerFace(talk, other, null)).toEqual({ mood: 'neutral', talking: false });
  });

  it('memilih jawaban membuat pemain mengucapkannya dengan ekspresi pilihan', () => {
    const picked = { text: 'Makasih ya', mood: 'smile' as const };
    const said = speechOf(picked, 10);
    expect(said.left).toBeCloseTo(1);
    expect(playerFace(talk, null, said)).toEqual({ mood: 'smile', talking: true });
    expect(playerFace(talk, null, { ...said, left: 0 })).toEqual({ mood: 'neutral', talking: false });
    expect(speechOf({ text: 'Hmm' }, 10).mood).toBe('neutral');
  });

  it('skema menolak ekspresi yang tidak dikenal', () => {
    const bad = [{ id: 'x', lines: [{ speaker: 'papan', text: 'a', mood: 'marah' }] }];
    expect(dialogFileSchema.safeParse(bad).success).toBe(false);
  });
});
