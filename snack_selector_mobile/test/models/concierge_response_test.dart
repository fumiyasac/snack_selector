import 'package:flutter_test/flutter_test.dart';
import 'package:snack_selector_mobile/models/concierge_response.dart';

void main() {
  group('ConciergeResponse.fromJson', () {
    test('items と message を正しくパースできること', () {
      final res = ConciergeResponse.fromJson(<String, dynamic>{
        'items': [
          {
            'recipe': {
              'id': 1,
              'name': 'クッキー',
              'description': 'd',
              'imageUrl': 'https://example.com/a.png',
              'category': 'sweet',
              'difficulty': 'easy',
              'prepTime': 10,
              'ingredients': ['a'],
              'steps': ['s'],
              'calories': null,
              'tags': ['t'],
              'createdAt': '2026-01-01T00:00:00.000Z',
              'updatedAt': '2026-01-02T00:00:00.000Z',
            },
            'reason': 'ぴったり',
          },
        ],
        'message': 'どうぞ',
      });

      expect(res.items, hasLength(1));
      expect(res.items.first.recipe.name, 'クッキー');
      expect(res.items.first.reason, 'ぴったり');
      expect(res.message, 'どうぞ');
    });

    test('itemsが空配列でもパースできること', () {
      final res = ConciergeResponse.fromJson(<String, dynamic>{
        'items': <dynamic>[],
        'message': '該当なし',
      });
      expect(res.items, isEmpty);
      expect(res.message, '該当なし');
    });
  });
}
