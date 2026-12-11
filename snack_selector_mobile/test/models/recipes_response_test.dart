import 'package:flutter_test/flutter_test.dart';
import 'package:snack_selector_mobile/models/recipes_response.dart';

void main() {
  group('RecipesResponse.fromJson', () {
    test('recipesとpaginationを正しくパースできること', () {
      final response = RecipesResponse.fromJson(<String, dynamic>{
        'recipes': [
          {
            'id': 1,
            'name': 'クッキー',
            'description': 'desc',
            'imageUrl': 'https://example.com/a.png',
            'category': 'sweet',
            'difficulty': 'easy',
            'prepTime': 10,
            'ingredients': ['a'],
            'steps': ['1'],
            'calories': null,
            'tags': ['t'],
            'createdAt': '2026-01-01T00:00:00.000Z',
            'updatedAt': '2026-01-01T00:00:00.000Z',
          },
        ],
        'pagination': {
          'page': 1,
          'limit': 10,
          'total': 1,
          'totalPages': 1,
          'hasMore': false,
        },
      });

      expect(response.recipes, hasLength(1));
      expect(response.recipes.first.name, 'クッキー');
      expect(response.recipes.first.calories, isNull);
      expect(response.pagination.page, 1);
      expect(response.pagination.hasMore, isFalse);
    });

    test('recipesが空配列でもパースできること', () {
      final response = RecipesResponse.fromJson(<String, dynamic>{
        'recipes': <dynamic>[],
        'pagination': {
          'page': 1,
          'limit': 10,
          'total': 0,
          'totalPages': 0,
          'hasMore': false,
        },
      });

      expect(response.recipes, isEmpty);
      expect(response.pagination.total, 0);
    });
  });
}
