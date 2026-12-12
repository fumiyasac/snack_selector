import { describe, it, expect } from 'vitest';
import {
  SYSTEM_PROMPT,
  SUGGEST_TOOL,
  buildUserMessage,
  buildUserMessageBlocks,
  buildStableBlock,
  buildVolatileBlock,
} from '../src/concierge/prompt';
import type { ConciergeCandidate } from '../src/concierge/types';

describe('concierge prompt', () => {
  const sampleCandidate: ConciergeCandidate = {
    id: 1,
    name: 'ショートブレッド',
    category: 'sweet',
    difficulty: 'easy',
    prepTime: 20,
    calories: 300,
    tags: ['焼き菓子'],
    ingredients: ['バター', '小麦粉'],
  };

  it('システムプロンプトに重要ルールが含まれていること', () => {
    expect(SYSTEM_PROMPT).toContain('候補リストに含まれる id');
    expect(SYSTEM_PROMPT).toContain('条件');
    // プロンプト注入対策の明記
    expect(SYSTEM_PROMPT).toContain('<user_request>');
  });

  it('候補リストにはsteps/descriptionが含まれないこと', () => {
    // ConciergeCandidate 型自体が steps/description を持たない
    expect('steps' in sampleCandidate).toBe(false);
    expect('description' in sampleCandidate).toBe(false);
    const msg = buildUserMessage('x', [sampleCandidate], []);
    expect(msg).not.toContain('"steps"');
    expect(msg).not.toContain('"description"');
  });

  it('ユーザー入力は<user_request>タグで囲まれていること', () => {
    const msg = buildUserMessage('卵なしで作れるもの', [sampleCandidate], []);
    expect(msg).toContain('<user_request>\n卵なしで作れるもの\n</user_request>');
  });

  it('候補リストは<candidates>タグで分離されていること', () => {
    const msg = buildUserMessage('q', [sampleCandidate], []);
    expect(msg).toContain('<candidates>');
    expect(msg).toContain('</candidates>');
  });

  it('お気に入りヒントがある場合のみ<favorite_hints>ブロックが出ること', () => {
    const withHints = buildUserMessage('q', [sampleCandidate], [
      { name: 'クッキー', tags: ['焼き菓子'] },
    ]);
    expect(withHints).toContain('<favorite_hints>');

    const withoutHints = buildUserMessage('q', [sampleCandidate], []);
    expect(withoutHints).not.toContain('<favorite_hints>');
  });

  it('SUGGEST_TOOLのスキーマがitems最大3件・recipeIdとreason必須になっていること', () => {
    expect(SUGGEST_TOOL.name).toBe('suggest_recipes');
    const schema = SUGGEST_TOOL.input_schema;
    expect(schema.properties.items.maxItems).toBe(3);
    expect(schema.properties.items.items.required).toEqual(['recipeId', 'reason']);
    expect(schema.required).toEqual(['items', 'message']);
  });

  describe('prompt caching 用ブロック構造', () => {
    it('buildUserMessageBlocks は 2 ブロック (stable / volatile) を返す', () => {
      const blocks = buildUserMessageBlocks('q', [sampleCandidate], []);
      expect(blocks).toHaveLength(2);
      expect(blocks[0].type).toBe('text');
      expect(blocks[1].type).toBe('text');
    });

    it('先頭 (stable) ブロックには cache_control: ephemeral が付く', () => {
      const blocks = buildUserMessageBlocks('q', [sampleCandidate], []);
      expect(blocks[0].cache_control).toEqual({ type: 'ephemeral' });
      // 2つ目は volatile。cache_control は付けない
      expect(blocks[1].cache_control).toBeUndefined();
    });

    it('stable ブロックには候補リストが含まれ、ユーザー要望は含まれない', () => {
      const blocks = buildUserMessageBlocks(
        '卵なしで作れるもの',
        [sampleCandidate],
        []
      );
      expect(blocks[0].text).toContain('<candidates>');
      expect(blocks[0].text).toContain('ショートブレッド');
      expect(blocks[0].text).not.toContain('<user_request>');
      expect(blocks[0].text).not.toContain('卵なしで作れるもの');
    });

    it('volatile ブロックには user_request、必要なら favorite_hints が入る', () => {
      const blocks = buildUserMessageBlocks(
        '卵なしで作れるもの',
        [sampleCandidate],
        [{ name: 'クッキー', tags: ['洋菓子'] }]
      );
      expect(blocks[1].text).toContain('<user_request>\n卵なしで作れるもの\n</user_request>');
      expect(blocks[1].text).toContain('<favorite_hints>');
      // 候補リストは stable に行っているので volatile には出ない
      expect(blocks[1].text).not.toContain('<candidates>');
    });

    it('stable ブロックの文字列はユーザー入力・お気に入りに影響されない (キャッシュヒット条件)', () => {
      const a = buildStableBlock([sampleCandidate]);
      const b = buildStableBlock([sampleCandidate]);
      expect(a).toBe(b);
      // volatile 側が違えば stable は同じまま
      const vol1 = buildVolatileBlock('q1', []);
      const vol2 = buildVolatileBlock('q2', [{ name: 'X', tags: [] }]);
      expect(vol1).not.toBe(vol2);
    });
  });
});
