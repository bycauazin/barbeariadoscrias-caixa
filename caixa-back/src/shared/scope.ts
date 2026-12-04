/**
 * Who and where a request acts. Built only by `requireShopMember`, from the
 * session's user (never from the body, the URL or the bot), and required by
 * every shop DAO: a call without it does not compile, and fails at run time
 * too (MissingScopeError) if it ever gets through as `undefined`.
 */

/** A shop's rows (`ShopDataDao`): filtered by shop. */
export type ShopScope = { readonly shopId: string };

/** A barber's own rows (`IndividualDao`): filtered by shop and user. */
export type Scope = ShopScope & { readonly userId: string };

/** What `requireShopMember` puts in `req.scope`. */
export type MemberScope = Scope & { readonly timezone: string; readonly shopName: string };
