import 'snack_recipe.dart';

class ConciergeItem {
  final SnackRecipe recipe;
  final String reason;

  ConciergeItem({required this.recipe, required this.reason});

  factory ConciergeItem.fromJson(Map<String, dynamic> json) {
    return ConciergeItem(
      recipe: SnackRecipe.fromJson(json['recipe'] as Map<String, dynamic>),
      reason: json['reason'] as String,
    );
  }
}

class ConciergeResponse {
  final List<ConciergeItem> items;
  final String message;

  ConciergeResponse({required this.items, required this.message});

  factory ConciergeResponse.fromJson(Map<String, dynamic> json) {
    return ConciergeResponse(
      items: (json['items'] as List<dynamic>)
          .map((e) => ConciergeItem.fromJson(e as Map<String, dynamic>))
          .toList(),
      message: json['message'] as String,
    );
  }
}
