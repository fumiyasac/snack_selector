# snack_selector_mobile — AIエージェント向けメモ

ルート [CLAUDE.md](../CLAUDE.md) を先に読むこと。ここにはmobile固有の補足のみ記す。

## 主なコマンド

```bash
flutter pub get
dart run build_runner build --delete-conflicting-outputs   # mockito/riverpod_generator
flutter analyze                                             # 変更後は必ず
flutter test                                                # 変更後は必ず
flutter test test/viewmodels/swipe_viewmodel_test.dart      # 単体ファイル指定も可
flutter run                                                 # 実機/エミュレータで起動
```

## テストの書き方

- `test/viewmodels/_fixtures.dart` の `fixtureRecipe` / `fixturePagination` を使うと短く書ける。
- ViewModelのテストでは `ProviderContainer(overrides: [...])` に
  `snackRecipeRepositoryProvider` (mockito製Mock) と `userIdProvider` (固定文字列) を注入する。
- `Repository` の呼び出しを失敗させたい時は **`thenThrow` ではなく `thenAnswer((_) async => throw ...)`** を使う。
  同期throwだと ViewModel の `build()` が「state更新→戻り値で上書き」の順になり、
  isLoading が true に戻ってしまう。
- 画面スモークテストでは `CachedNetworkImage` が永続的に回り続けるため、
  `pumpAndSettle` は使わず `pump()` + `pump(Duration(...))` を数回呼ぶ。
- `CardSwiper` は表示件数(デフォルト2)以上のレシピが必要。
  スワイプ画面のテストでは3件以上の fixture を用意する。

## モック生成

mockito用の `.mocks.dart` はコミットに含めている (CIで生成するが、ローカルでも
Flutter 3.50 + build_runner ^2.17.0 で安定して出力できる)。
生成対象を増やす場合は `@GenerateMocks([...])` の指定を書いた上で:

```bash
dart run build_runner build --delete-conflicting-outputs
```

## 注意

- 新しいProviderは `lib/providers/providers.dart` に置き、
  ViewModelからは `ref.read(providerName)` で取得する。
- 状態クラス (`XxxState`) は必ず `copyWith` を持たせ、不変で扱う。
- View は `ref.watch(viewModelProvider)` を直接使ってよいが、
  `ref.read(viewModelProvider.notifier)` 経由のメソッド呼び出しに留め、
  ロジックをView側に書かない。
