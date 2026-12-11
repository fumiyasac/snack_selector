import 'package:flutter_test/flutter_test.dart';
import 'package:snack_selector_mobile/models/snack_recipe.dart';

void main() {
  group('SnackRecipe.fromJson', () {
    final baseJson = <String, dynamic>{
      'id': 1,
      'name': 'チョコクッキー',
      'description': 'サクサクのチョコクッキー',
      'imageUrl': 'https://example.com/cookie.png',
      'category': 'sweet',
      'difficulty': 'easy',
      'prepTime': 15,
      'ingredients': ['小麦粉', '砂糖', 'チョコ'],
      'steps': ['混ぜる', '焼く'],
      'calories': 250,
      'tags': ['お菓子', '焼き菓子'],
      'createdAt': '2026-01-01T00:00:00.000Z',
      'updatedAt': '2026-01-02T00:00:00.000Z',
    };

    test('必須項目と任意項目を含むJSONを正しくパースできること', () {
      final recipe = SnackRecipe.fromJson(baseJson);

      expect(recipe.id, 1);
      expect(recipe.name, 'チョコクッキー');
      expect(recipe.description, 'サクサクのチョコクッキー');
      expect(recipe.imageUrl, 'https://example.com/cookie.png');
      expect(recipe.category, 'sweet');
      expect(recipe.difficulty, 'easy');
      expect(recipe.prepTime, 15);
      expect(recipe.ingredients, ['小麦粉', '砂糖', 'チョコ']);
      expect(recipe.steps, ['混ぜる', '焼く']);
      expect(recipe.calories, 250);
      expect(recipe.tags, ['お菓子', '焼き菓子']);
      expect(recipe.createdAt, DateTime.parse('2026-01-01T00:00:00.000Z'));
      expect(recipe.updatedAt, DateTime.parse('2026-01-02T00:00:00.000Z'));
    });

    test('caloriesがnullでもパースできること', () {
      final json = Map<String, dynamic>.from(baseJson)..['calories'] = null;

      final recipe = SnackRecipe.fromJson(json);

      expect(recipe.calories, isNull);
    });
  });
}
