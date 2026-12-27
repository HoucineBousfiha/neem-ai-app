// Every API route in one table, served by the single catch-all route src/app/api/[...path]+api.ts.
// EAS Hosting (Cloudflare Workers) loads each +api file as its own bundle with its own copy of every
// library; 42 of them came to ~53 MB and risked "Script startup exceeded CPU time limit". One bundle
// loads them once. A handler lives in src/lib/server/routes/<path>.ts, where [id] is a parameter, and
// router.test.ts checks each file is in this table.

import { withRequestDatabase } from "@/db";

import { recordAiCost } from "./ai-costs";
import { preflight, withCors } from "./cors";
import { error } from "./http";
import { nudgeLive } from "./live";
import { matchRoute, type RouteTable } from "./route-match";
import * as adminActivity from "./routes/admin/activity";
import * as adminBrands from "./routes/admin/brands";
import * as adminBrandsIdEdit from "./routes/admin/brands/[id]/edit";
import * as adminCatalog from "./routes/admin/catalog";
import * as adminCatalogIdAction from "./routes/admin/catalog/[id]/action";
import * as adminCatalogIdEdit from "./routes/admin/catalog/[id]/edit";
import * as adminCatalogIdMerge from "./routes/admin/catalog/[id]/merge";
import * as adminCategories from "./routes/admin/categories";
import * as adminCategoriesIdEdit from "./routes/admin/categories/[id]/edit";
import * as adminCities from "./routes/admin/cities";
import * as adminCitiesIdEdit from "./routes/admin/cities/[id]/edit";
import * as adminCorrections from "./routes/admin/corrections";
import * as adminCorrectionsIdResolve from "./routes/admin/corrections/[id]/resolve";
import * as adminMe from "./routes/admin/me";
import * as adminOffers from "./routes/admin/offers";
import * as adminOffersIdAction from "./routes/admin/offers/[id]/action";
import * as adminOffersIdEdit from "./routes/admin/offers/[id]/edit";
import * as adminOrders from "./routes/admin/orders";
import * as adminOrdersIdContact from "./routes/admin/orders/[id]/contact";
import * as adminOrdersIdMove from "./routes/admin/orders/[id]/move";
import * as adminOverview from "./routes/admin/overview";
import * as adminPhones from "./routes/admin/phones";
import * as adminPhonesBlock from "./routes/admin/phones/block";
import * as adminPhonesUnblock from "./routes/admin/phones/unblock";
import * as adminProducts from "./routes/admin/products";
import * as adminProductsIdReview from "./routes/admin/products/[id]/review";
import * as adminReports from "./routes/admin/reports";
import * as adminReportsIdDecide from "./routes/admin/reports/[id]/decide";
import * as adminReturns from "./routes/admin/returns";
import * as adminReturnsIdResolve from "./routes/admin/returns/[id]/resolve";
import * as adminReviews from "./routes/admin/reviews";
import * as adminReviewsIdAction from "./routes/admin/reviews/[id]/action";
import * as adminReviewsIdReviewer from "./routes/admin/reviews/[id]/reviewer";
import * as adminSearch from "./routes/admin/search";
import * as adminShops from "./routes/admin/shops";
import * as adminShopsIdAction from "./routes/admin/shops/[id]/action";
import * as adminShopsIdEdit from "./routes/admin/shops/[id]/edit";
import * as adminShopsIdReview from "./routes/admin/shops/[id]/review";
import * as adminUsers from "./routes/admin/users";
import * as adminVerifications from "./routes/admin/verifications";
import * as adminVerificationsIdReview from "./routes/admin/verifications/[id]/review";
import * as appVersion from "./routes/app-version";
import * as assistant from "./routes/assistant";
import * as assistantActionsId from "./routes/assistant/actions/[id]";
import * as assistantConversations from "./routes/assistant/conversations";
import * as assistantConversationsId from "./routes/assistant/conversations/[id]";
import * as assistantMessages from "./routes/assistant/messages";
import * as billingSync from "./routes/billing/sync";
import * as cart from "./routes/cart";
import * as chats from "./routes/chats";
import * as chatsShop from "./routes/chats/[shop]";
import * as checkout from "./routes/checkout";
import * as dataCopy from "./routes/data-copy";
import * as events from "./routes/events";
import * as favorites from "./routes/favorites";
import * as favoritesSlug from "./routes/favorites/[slug]";
import * as follows from "./routes/follows";
import * as followsSlug from "./routes/follows/[slug]";
import * as faceModels from "./routes/face-models";
import * as health from "./routes/health";
import * as inngest from "./routes/inngest";
import * as marketplaceCart from "./routes/marketplace/cart";
import * as marketplaceCartSuggestions from "./routes/marketplace/cart/suggestions";
import * as marketplaceHome from "./routes/marketplace/home";
import * as marketplaceMeta from "./routes/marketplace/meta";
import * as marketplaceOrders from "./routes/marketplace/orders";
import * as marketplaceOrdersToken from "./routes/marketplace/orders/[token]";
import * as marketplaceOrdersTokenCancel from "./routes/marketplace/orders/[token]/cancel";
import * as marketplaceOrdersTokenReview from "./routes/marketplace/orders/[token]/review";
import * as marketplaceOrdersTokenReturn from "./routes/marketplace/orders/[token]/return";
import * as marketplaceOrdersTokenReturnDispute from "./routes/marketplace/orders/[token]/return/dispute";
import * as marketplaceHistory from "./routes/marketplace/history";
import * as marketplaceSearch from "./routes/marketplace/search";
import * as marketplaceSearchSuggest from "./routes/marketplace/search/suggest";
import * as marketplaceProductsSlug from "./routes/marketplace/products/[slug]";
import * as marketplaceProductsSlugReviews from "./routes/marketplace/products/[slug]/reviews";
import * as marketplaceShops from "./routes/marketplace/shops";
import * as marketplaceShopsSlug from "./routes/marketplace/shops/[slug]";
import * as me from "./routes/me";
import * as meCity from "./routes/me/city";
import * as meDataCopy from "./routes/me/data-copy";
import * as meDisclaimer from "./routes/me/disclaimer";
import * as meFaceModel from "./routes/me/face-model";
import * as mePassword from "./routes/me/password";
import * as meToTry from "./routes/me/to-try";
import * as meToTrySlug from "./routes/me/to-try/[slug]";
import * as marketplaceTry from "./routes/marketplace/try";
import * as meSimulationAllowance from "./routes/me/simulation-allowance";
import * as myShop from "./routes/my-shop";
import * as myShopBulk from "./routes/my-shop/bulk";
import * as myShopBulkMatch from "./routes/my-shop/bulk/match";
import * as myShopCatalog from "./routes/my-shop/catalog";
import * as myShopChats from "./routes/my-shop/chats";
import * as myShopChatsId from "./routes/my-shop/chats/[id]";
import * as myShopDailyEmail from "./routes/my-shop/daily-email";
import * as myShopOrders from "./routes/my-shop/orders";
import * as myShopOrdersNumber from "./routes/my-shop/orders/[number]";
import * as myShopOrdersNumberStatus from "./routes/my-shop/orders/[number]/status";
import * as myShopOrdersNumberReturn from "./routes/my-shop/orders/[number]/return";
import * as myShopOrdersNumberReturnRefunded from "./routes/my-shop/orders/[number]/return/refunded";
import * as myShopProducts from "./routes/my-shop/products";
import * as myShopProductsDraft from "./routes/my-shop/products/draft";
import * as myShopProductsSlug from "./routes/my-shop/products/[slug]";
import * as myShopProductsSlugCorrection from "./routes/my-shop/products/[slug]/correction";
import * as myShopPromotions from "./routes/my-shop/promotions";
import * as myShopPromotionsIdStop from "./routes/my-shop/promotions/[id]/stop";
import * as myShopSales from "./routes/my-shop/sales";
import * as myShopTeam from "./routes/my-shop/team";
import * as myShopTeamInvitesId from "./routes/my-shop/team/invites/[id]";
import * as myShopTeamMembersUserId from "./routes/my-shop/team/members/[userId]";
import * as myShopVerification from "./routes/my-shop/verification";
import * as orders from "./routes/orders";
import * as ordersNumber from "./routes/orders/[number]";
import * as ordersNumberCancel from "./routes/orders/[number]/cancel";
import * as ordersNumberReview from "./routes/orders/[number]/review";
import * as ordersNumberReturn from "./routes/orders/[number]/return";
import * as ordersNumberReturnDispute from "./routes/orders/[number]/return/dispute";
import * as notifications from "./routes/notifications";
import * as notificationsId from "./routes/notifications/[id]";
import * as productScans from "./routes/product-scans";
import * as productScansId from "./routes/product-scans/[id]";
import * as productScansIdLabel from "./routes/product-scans/[id]/label";
import * as productScansIdListing from "./routes/product-scans/[id]/listing";
import * as productScansIdManual from "./routes/product-scans/[id]/manual";
import * as productScansIdRelevance from "./routes/product-scans/[id]/relevance";
import * as productScansIdReport from "./routes/product-scans/[id]/report";
import * as productScansListing from "./routes/product-scans/listing";
import * as pushDevices from "./routes/push-devices";
import * as report from "./routes/report";
import * as reports from "./routes/reports";
import * as routines from "./routes/routines";
import * as routinesReady from "./routes/routines/ready";
import * as routinesId from "./routes/routines/[id]";
import * as routinesIdTasks from "./routes/routines/[id]/tasks";
import * as shopInvitesToken from "./routes/shop-invites/[token]";
import * as shopInvitesTokenAccept from "./routes/shop-invites/[token]/accept";
import * as simulations from "./routes/simulations";
import * as simulationsId from "./routes/simulations/[id]";
import * as simulationsIdInsights from "./routes/simulations/[id]/insights";
import * as simulationsIdNotify from "./routes/simulations/[id]/notify";
import * as simulationsIdRetry from "./routes/simulations/[id]/retry";
import * as simulationsIdUnlock from "./routes/simulations/[id]/unlock";
import * as skinProfiles from "./routes/skin-profiles";
import * as skinProfilesId from "./routes/skin-profiles/[id]";
import * as skinProfilesIdConfirm from "./routes/skin-profiles/[id]/confirm";
import * as skinProfilesLatest from "./routes/skin-profiles/latest";
import * as uploadsAuth from "./routes/uploads/auth";
import * as webhooksClerk from "./routes/webhooks/clerk";
import * as webhooksRevenuecat from "./routes/webhooks/revenuecat";
import { setAiCostRecorder } from "./sentry";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Method = (typeof METHODS)[number];
type Handler = (request: Request, params: Record<string, string>) => Response | Promise<Response>;
type RouteModule = Partial<Record<Method, Handler>>;

export const routes: RouteTable<RouteModule> = [
  ["admin/activity", adminActivity],
  ["admin/brands", adminBrands],
  ["admin/brands/:id/edit", adminBrandsIdEdit],
  ["admin/catalog", adminCatalog],
  ["admin/catalog/:id/action", adminCatalogIdAction],
  ["admin/catalog/:id/edit", adminCatalogIdEdit],
  ["admin/catalog/:id/merge", adminCatalogIdMerge],
  ["admin/categories", adminCategories],
  ["admin/categories/:id/edit", adminCategoriesIdEdit],
  ["admin/cities", adminCities],
  ["admin/cities/:id/edit", adminCitiesIdEdit],
  ["admin/corrections", adminCorrections],
  ["admin/corrections/:id/resolve", adminCorrectionsIdResolve],
  ["admin/me", adminMe],
  ["admin/offers", adminOffers],
  ["admin/offers/:id/action", adminOffersIdAction],
  ["admin/offers/:id/edit", adminOffersIdEdit],
  ["admin/orders", adminOrders],
  ["admin/orders/:id/contact", adminOrdersIdContact],
  ["admin/orders/:id/move", adminOrdersIdMove],
  ["admin/overview", adminOverview],
  ["admin/phones", adminPhones],
  ["admin/phones/block", adminPhonesBlock],
  ["admin/phones/unblock", adminPhonesUnblock],
  ["admin/products", adminProducts],
  ["admin/products/:id/review", adminProductsIdReview],
  ["admin/reports", adminReports],
  ["admin/reports/:id/decide", adminReportsIdDecide],
  ["admin/returns", adminReturns],
  ["admin/returns/:id/resolve", adminReturnsIdResolve],
  ["admin/reviews", adminReviews],
  ["admin/reviews/:id/action", adminReviewsIdAction],
  ["admin/reviews/:id/reviewer", adminReviewsIdReviewer],
  ["admin/search", adminSearch],
  ["admin/shops", adminShops],
  ["admin/shops/:id/action", adminShopsIdAction],
  ["admin/shops/:id/edit", adminShopsIdEdit],
  ["admin/shops/:id/review", adminShopsIdReview],
  ["admin/users", adminUsers],
  ["admin/verifications", adminVerifications],
  ["admin/verifications/:id/review", adminVerificationsIdReview],
  ["app-version", appVersion],
  ["assistant", assistant],
  ["assistant/actions/:id", assistantActionsId],
  ["assistant/conversations", assistantConversations],
  ["assistant/conversations/:id", assistantConversationsId],
  ["assistant/messages", assistantMessages],
  ["billing/sync", billingSync],
  ["cart", cart],
  ["chats", chats],
  ["chats/:shop", chatsShop],
  ["checkout", checkout],
  ["data-copy", dataCopy],
  ["events", events],
  ["favorites", favorites],
  ["favorites/:slug", favoritesSlug],
  ["follows", follows],
  ["follows/:slug", followsSlug],
  ["face-models", faceModels],
  ["health", health],
  ["inngest", inngest],
  ["marketplace/try", marketplaceTry],
  ["marketplace/cart", marketplaceCart],
  ["marketplace/cart/suggestions", marketplaceCartSuggestions],
  ["marketplace/home", marketplaceHome],
  ["marketplace/meta", marketplaceMeta],
  ["marketplace/orders", marketplaceOrders],
  ["marketplace/orders/:token", marketplaceOrdersToken],
  ["marketplace/orders/:token/cancel", marketplaceOrdersTokenCancel],
  ["marketplace/orders/:token/review", marketplaceOrdersTokenReview],
  ["marketplace/orders/:token/return", marketplaceOrdersTokenReturn],
  ["marketplace/orders/:token/return/dispute", marketplaceOrdersTokenReturnDispute],
  ["marketplace/products/:slug", marketplaceProductsSlug],
  ["marketplace/products/:slug/reviews", marketplaceProductsSlugReviews],
  ["marketplace/history", marketplaceHistory],
  ["marketplace/search", marketplaceSearch],
  ["marketplace/search/suggest", marketplaceSearchSuggest],
  ["marketplace/shops", marketplaceShops],
  ["marketplace/shops/:slug", marketplaceShopsSlug],
  ["me", me],
  ["me/city", meCity],
  ["me/data-copy", meDataCopy],
  ["me/disclaimer", meDisclaimer],
  ["me/face-model", meFaceModel],
  ["me/password", mePassword],
  ["me/simulation-allowance", meSimulationAllowance],
  ["me/to-try", meToTry],
  ["me/to-try/:slug", meToTrySlug],
  ["notifications", notifications],
  ["my-shop", myShop],
  ["my-shop/bulk", myShopBulk],
  ["my-shop/bulk/match", myShopBulkMatch],
  ["my-shop/catalog", myShopCatalog],
  ["my-shop/chats", myShopChats],
  ["my-shop/chats/:id", myShopChatsId],
  ["my-shop/daily-email", myShopDailyEmail],
  ["my-shop/orders", myShopOrders],
  ["my-shop/orders/:number", myShopOrdersNumber],
  ["my-shop/orders/:number/status", myShopOrdersNumberStatus],
  ["my-shop/orders/:number/return", myShopOrdersNumberReturn],
  ["my-shop/orders/:number/return/refunded", myShopOrdersNumberReturnRefunded],
  ["my-shop/products", myShopProducts],
  ["my-shop/products/draft", myShopProductsDraft],
  ["my-shop/products/:slug", myShopProductsSlug],
  ["my-shop/products/:slug/correction", myShopProductsSlugCorrection],
  ["my-shop/promotions", myShopPromotions],
  ["my-shop/promotions/:id/stop", myShopPromotionsIdStop],
  ["my-shop/sales", myShopSales],
  ["my-shop/team", myShopTeam],
  ["my-shop/team/invites/:id", myShopTeamInvitesId],
  ["my-shop/team/members/:userId", myShopTeamMembersUserId],
  ["my-shop/verification", myShopVerification],
  ["orders", orders],
  ["orders/:number", ordersNumber],
  ["orders/:number/cancel", ordersNumberCancel],
  ["orders/:number/review", ordersNumberReview],
  ["orders/:number/return", ordersNumberReturn],
  ["orders/:number/return/dispute", ordersNumberReturnDispute],
  ["notifications/:id", notificationsId],
  ["product-scans", productScans],
  ["product-scans/:id", productScansId],
  ["product-scans/:id/label", productScansIdLabel],
  ["product-scans/:id/listing", productScansIdListing],
  ["product-scans/:id/manual", productScansIdManual],
  ["product-scans/:id/relevance", productScansIdRelevance],
  ["product-scans/:id/report", productScansIdReport],
  ["product-scans/listing", productScansListing],
  ["push-devices", pushDevices],
  ["report", report],
  ["reports", reports],
  ["routines", routines],
  ["routines/ready", routinesReady],
  ["routines/:id", routinesId],
  ["routines/:id/tasks", routinesIdTasks],
  ["shop-invites/:token", shopInvitesToken],
  ["shop-invites/:token/accept", shopInvitesTokenAccept],
  ["simulations", simulations],
  ["simulations/:id", simulationsId],
  ["simulations/:id/insights", simulationsIdInsights],
  ["simulations/:id/notify", simulationsIdNotify],
  ["simulations/:id/retry", simulationsIdRetry],
  ["simulations/:id/unlock", simulationsIdUnlock],
  ["skin-profiles", skinProfiles],
  ["skin-profiles/:id", skinProfilesId],
  ["skin-profiles/:id/confirm", skinProfilesIdConfirm],
  ["skin-profiles/latest", skinProfilesLatest],
  ["uploads/auth", uploadsAuth],
  ["webhooks/clerk", webhooksClerk],
  ["webhooks/revenuecat", webhooksRevenuecat],
];

// Every AI call made by a route or a background job counts toward the day's budget.
setAiCostRecorder(recordAiCost);

/**
 * Requests that make a handful of queries: each query goes over HTTP, one round trip, instead of
 * opening a connection first, which takes longer than the queries themselves. Only for handlers
 * whose number of queries is small and fixed (not one per row), to stay well under the ~16 network
 * calls a request may make, and that never call `db.transaction` (HTTP has none; src/db/index.ts).
 */
const FEW_QUERIES = new Set<Handler>([
  // Shopping.
  marketplaceCart.POST,
  marketplaceCartSuggestions.POST,
  marketplaceHome.GET,
  marketplaceMeta.GET,
  marketplaceOrders.POST,
  marketplaceOrdersToken.GET,
  marketplaceProductsSlug.GET,
  marketplaceProductsSlugReviews.GET,
  marketplaceSearch.GET,
  marketplaceSearchSuggest.GET,
  marketplaceShops.GET,
  marketplaceShopsSlug.GET,
  // A signed-in person's own things.
  cart.GET,
  cart.PUT,
  chats.GET,
  chatsShop.GET,
  chatsShop.POST,
  chatsShop.PATCH,
  myShopChats.GET,
  myShopChatsId.GET,
  myShopChatsId.POST,
  myShopChatsId.PATCH,
  faceModels.GET,
  favorites.GET,
  follows.GET,
  myShopSales.GET,
  myShopPromotions.GET,
  myShopBulkMatch.POST,
  me.GET,
  meSimulationAllowance.GET,
  notifications.GET,
  notifications.PATCH,
  orders.GET,
  ordersNumber.GET,
  routines.GET,
  // Their shop.
  myShop.GET,
  myShopOrders.GET,
  myShopOrdersNumber.GET,
  myShopProducts.GET,
  myShopProductsSlug.GET,
  myShopTeam.GET,
  // The dashboard's first screen.
  adminMe.GET,
  adminOverview.GET,
]);

/** They read, though they are sent with POST (a list too long for an address): nothing to tell after them. */
const READS = new Set<Handler>([marketplaceCart.POST, marketplaceCartSuggestions.POST, marketplaceOrders.POST, myShopBulkMatch.POST]);

/**
 * Serves `/api/<path>`: 404 for an unknown path, 405 (with Allow) for a method the route doesn't
 * have. Browsers on the website (neemai.app) get CORS headers and their preflights answered.
 */
export async function dispatch(request: Request) {
  if (request.method === "OPTIONS") return preflight(request);
  return withCors(request, await route(request));
}

async function route(request: Request) {
  const path = new URL(request.url).pathname.replace(/^\/api(\/|$)/, "");
  const match = matchRoute(routes, path);
  if (!match) return error("not_found", 404);
  const handler = match.module[request.method as Method];
  if (!handler) {
    const allow = METHODS.filter((method) => match.module[method]).join(", ");
    return Response.json({ error: "method_not_allowed" }, { status: 405, headers: { Allow: allow } });
  }
  const response = await (FEW_QUERIES.has(handler) ? handler(request, match.params) : withRequestDatabase(() => handler(request, match.params)));
  // Whatever it changed shows on the other screens (PLAN.md 7.10). Background jobs too: they run as POSTs from Inngest.
  if (request.method !== "GET" && response.ok && !READS.has(handler)) nudgeLive();
  return response;
}
