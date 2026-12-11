import 'package:snack_selector_mobile/models/pagination.dart';
import 'package:snack_selector_mobile/models/snack_recipe.dart';

SnackRecipe fixtureRecipe({
  int id = 1,
  String name = 'レシピ',
  String category = 'sweet',
  String difficulty = 'easy',
}) {
  return SnackRecipe(
    id: id,
    name: name,
    description: 'desc',
    imageUrl: 'https://example.com/$id.png',
    category: category,
    difficulty: difficulty,
    prepTime: 10,
    ingredients: const ['a', 'b'],
    steps: const ['step1'],
    calories: 100,
    tags: const ['t1'],
    createdAt: DateTime.utc(2026, 1, 1),
    updatedAt: DateTime.utc(2026, 1, 2),
  );
}

Pagination fixturePagination({
  int page = 1,
  int limit = 10,
  int total = 10,
  int totalPages = 1,
  bool hasMore = false,
}) {
  return Pagination(
    page: page,
    limit: limit,
    total: total,
    totalPages: totalPages,
    hasMore: hasMore,
  );
}
