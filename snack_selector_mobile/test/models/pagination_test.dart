import 'package:flutter_test/flutter_test.dart';
import 'package:snack_selector_mobile/models/pagination.dart';

void main() {
  group('Pagination.fromJson', () {
    test('正常系: 全フィールドを正しくパースできること', () {
      final pagination = Pagination.fromJson(<String, dynamic>{
        'page': 2,
        'limit': 10,
        'total': 25,
        'totalPages': 3,
        'hasMore': true,
      });

      expect(pagination.page, 2);
      expect(pagination.limit, 10);
      expect(pagination.total, 25);
      expect(pagination.totalPages, 3);
      expect(pagination.hasMore, isTrue);
    });
  });
}
