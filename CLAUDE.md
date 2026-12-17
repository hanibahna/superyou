# Working on SuperYou

## Website and iPhone app stay in step (owner's rule, 16 Dec 2026)

Every customer-facing change to the website is made in the iPhone app too, in the same piece of work.

- The app is `ios-native/` (SwiftUI, bundle id com.superyoulb.app). It reads the live shop through `app/api/app/v1/*`.
- Content set in the admin (menu, home sections, banners, prices, delivery threshold, pages, tips) reaches the app on its own through those APIs. Check that the app API actually sends any new field.
- New screens, buttons, rules or wording need Swift changes. Make them, then:
  1. raise `CURRENT_PROJECT_VERSION` in `ios-native/SuperYou.xcodeproj/project.pbxproj` once per batch (unless the current build number was never uploaded),
  2. copy `ios-native` to the owner's Mac (Downloads/SuperYou-iOS-build<N>) and build it in Xcode,
  3. update the App Store pack (Downloads/SuperYou App Store build <N>) if the listing, privacy answers or review notes change.
- The home page is built once in `lib/home-feed.ts` for both the website (`app/(shop)/page.tsx`) and the app (`app/api/app/v1/home`). Change home blocks there, not in one place only; a new block type needs a case in `HomeSectionView` (ios-native/Sources/HomeView.swift).
- Pages the app shows as web pages (SitePage) update with the website, but a new page needs a way in from the app.
- Admin-only changes and the Google/Meta feeds don't need app work.

The owner uploads to App Store Connect himself (Apple account h.bahna@apostrophe.agency).

## Marketplace copy (branch `marketplace`, Vercel project `superyou-market`)

- Test copy of the shop with other sellers. Never merge this branch into `main` as is.
- `NEXT_PUBLIC_MARKET_MODE=1` (set only on superyou-market) puts every database key under `mk:` (lib/db-core), blocks all outgoing POSTs except the database (instrumentation.ts), and turns off crons and webhooks.
- The first request copies today's catalogue from the live keys (read-only, lib/market-seed) and adds 3 demo sellers.
- Marketplace code: lib/market*.ts, components/market, app/(shop)/sell|seller|sellers, app/admin/(panel)/market, app/api/seller, app/api/admin/market.
- iPhone app: not part of the marketplace copy (website only for now, owner's choice 17 Dec 2026).
