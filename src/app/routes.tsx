import type { ComponentType } from "preact";
import { LoginPage } from "../pages/LoginPage";
import { HomePage } from "../pages/HomePage";
import { TimeseriesPage } from "../pages/TimeseriesPage";
import { NotificationsPage } from "../pages/NotificationsPage";
import { StatusPage } from "../pages/StatusPage";
import { AccountPage } from "../pages/AccountPage";
import { SearchPage } from "../pages/SearchPage";
import { AccountAreaPage } from "../pages/AccountAreaPage";
import { HashtagPage, PublicPage } from "../pages/DiscoverPages";
import { BookmarksPage, BoostsPage, FavouritesPage } from "../pages/LibraryPages";
import { ListsPage, ListPage } from "../pages/ListsPage";
import { FiltersPage } from "../pages/FiltersPage";
import { ScheduledPage } from "../pages/ScheduledPage";
import { TrendingPage } from "../pages/TrendingPage";
import { NewsletterPage } from "../pages/NewsletterPage";
import { SettingsPage } from "../pages/SettingsPage";
import { ManageColumnsPage } from "../pages/ManageColumnsPage";
import { MessagesPage } from "../pages/MessagesPage";
import { AccountsPage } from "../pages/AccountsPage";
import { CollectionPage } from "../pages/CollectionPage";
import { CollectionEditorPage } from "../pages/CollectionEditorPage";
import { CollectionsPage } from "../pages/CollectionsPage";
import { CollectionAccountsPage } from "../pages/CollectionAccountsPage";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface AppRoute {
  pattern: string;
  page: ComponentType<any>;
  auth?: boolean;
  /** Column centered on screen (reading views, e.g. the toot thread). */
  centered?: boolean;
  /** Page uses the full arena width on desktop (its content centers itself). */
  wide?: boolean;
}

export const routes: AppRoute[] = [
  { pattern: "/login", page: LoginPage },
  { pattern: "/", page: HomePage, auth: true },
  { pattern: "/timeseries", page: TimeseriesPage, auth: true, wide: true },
  { pattern: "/notifications", page: NotificationsPage, auth: true },
  { pattern: "/notifications/all", page: NotificationsPage, auth: true },
  { pattern: "/notifications/grouped", page: NotificationsPage, auth: true },
  { pattern: "/mentions", page: MentionsRoute, auth: true },
  { pattern: "/messages", page: MessagesPage, auth: true },
  { pattern: "/b", page: BookmarksPage, auth: true },
  { pattern: "/f", page: FavouritesPage, auth: true },
  { pattern: "/boosts", page: BoostsPage, auth: true },
  { pattern: "/scheduled", page: ScheduledPage, auth: true },
  { pattern: "/l", page: ListsPage, auth: true },
  { pattern: "/l/:id", page: ListPage, auth: true },
  { pattern: "/ft", page: FiltersPage, auth: true },
  { pattern: "/trending", page: TrendingPage },
  { pattern: "/newsletter", page: NewsletterPage, wide: true },
  { pattern: "/settings", page: SettingsPage, auth: true },
  { pattern: "/columns", page: ManageColumnsPage, auth: true },
  { pattern: "/account/:section?", page: AccountAreaPage, auth: true },
  { pattern: "/accounts", page: AccountsPage },
  { pattern: "/search", page: SearchPage },
  { pattern: "/:instance?/s/:id", page: StatusPage, centered: true },
  { pattern: "/collections", page: CollectionsPage, auth: true, centered: true },
  { pattern: "/collections/new", page: CollectionEditorPage, auth: true, centered: true },
  {
    pattern: "/:instance?/c/:id/accounts",
    page: CollectionAccountsPage,
    auth: true,
    centered: true,
  },
  { pattern: "/:instance?/c/:id/edit", page: CollectionEditorPage, auth: true, centered: true },
  { pattern: "/:instance?/c/:id", page: CollectionPage, centered: true },
  { pattern: "/:instance?/a/:id", page: AccountPage },
  { pattern: "/:instance?/t/:tag", page: HashtagPage },
  { pattern: "/:instance?/p/:scope", page: PublicPage },
  { pattern: "/:instance?/p", page: PublicPage },
  { pattern: "/:instance?/search", page: SearchPage },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function MentionsRoute(props: any) {
  return <NotificationsPage {...props} mode="mentions" />;
}
