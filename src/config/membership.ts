/**
 * Membership provider: how this build handles visitor accounts and paid tiers.
 *
 *  - "hub"  : members sign in and pay through Ebenworks Accounts, billed through Paynow.
 *             No secrets here. It needs a product key that Ebenworks issues.
 *  - "none" : no membership. The `membership` and `vault` modules stay off.
 *
 * This file is CLIENT-owned: it is yours to edit, and an engine upgrade will
 * never overwrite it.
 */
export type MembershipProvider = "hub" | "none";

export interface MembershipConfig {
  provider: MembershipProvider;
  /** provider="hub": your accounts-hub product key. */
  hubProduct?: string;
}

export const membership: MembershipConfig = {
  provider: "none",
};
