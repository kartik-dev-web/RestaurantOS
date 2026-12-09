# RestaurantOS — Database Design (MongoDB + Mongoose)

Conventions: all collections have `createdAt/updatedAt`; tenant-owned ones have `restaurantId` (ObjectId, indexed first in every compound index). Money is stored as **integer minor units** (paise/cents) + `currency`. Refs are ObjectIds; integrity is enforced in services and inside transactions. Soft delete via `deletedAt` where history matters. Transactions (replica set) are used for: order create, status change + history, payment confirmation, loyalty redeem, bill split.

| Collection | Key fields | Indexes / constraints |
|---|---|---|
| **User** | email, phone, passwordHash, name, isActive, lastLoginAt, refreshTokens[{hash,family,expiresAt}] | unique email (sparse) |
| **Role** (static permission sets) | key (SUPER_ADMIN…CUSTOMER), permissions[] | unique key |
| **Restaurant** | name, slug, logo, currency, timezone, plan, status, address, owner(User) | unique slug |
| **RestaurantSettings** | restaurantId, taxRules[{name,rate,inclusive}], serviceChargePct, tipPresets[], wifi{ssid,password}, paymentProvider, brandColor, loyaltyRules{earnPerUnit,redeemRate}, opening hours | unique restaurantId |
| **Staff** | restaurantId, userId, role, stationIds[], assignedTableIds[], isOnShift | unique (restaurantId,userId) |
| **Table** | restaurantId, number, label, capacity, zone, position{x,y,shape}, status(FREE/OCCUPIED/ORDERING/ASSISTANCE/BILL/CLEANING), assignedStaffId, currentOrderId | unique (restaurantId,number) |
| **QRCode** | restaurantId, tableId, tokenHash, version, revokedAt | unique tokenHash; one active per table |
| **MenuCategory** | restaurantId, name, description, image, sort, isActive | (restaurantId,sort) |
| **MenuItem** | restaurantId, categoryId, name, description, images[], basePrice, dietary(VEG/VEGAN/NON_VEG), spiceLevel(0-4), allergenIds[], ingredients[], stationId, prepTimeMin, isAvailable, customizations[{name,required,options[{name,priceDelta}]}], tags | text index (name,description); (restaurantId,categoryId,isAvailable) |
| **MenuItemVariant** | restaurantId, itemId, name(Small/Large), priceDelta/price, sku | (restaurantId,itemId) |
| **Allergen** | restaurantId (null = global), name, icon | unique (restaurantId,name) |
| **KitchenStation** | restaurantId, name(Grill/Beverage/Main/Dessert), color, isActive | unique (restaurantId,name) |
| **Customer** | restaurantId, phone, email, name, marketingConsent | unique (restaurantId,phone) sparse |
| **Order** | restaurantId, orderNumber (per-restaurant counter), tableId, customerId, sessionId, status, version, subtotal, discountTotal, taxTotal, tip, total, couponId, paymentStatus, placedAt, notes | unique (restaurantId,orderNumber); (restaurantId,status,placedAt); (restaurantId,tableId,status) |
| **OrderItem** (embedded in Order *and* mirrored for KDS queries) | itemId, nameSnapshot, variantSnapshot, unitPrice, qty, customizations, instructions, allergenSnapshot, stationId, status, startedAt, readyAt | (restaurantId,stationId,status) |
| **OrderStatusHistory** | restaurantId, orderId, from, to, actorId/actorType, at, reason | (orderId,at) |
| **CustomerRequest** | restaurantId, tableId, type(CALL_WAITER/WATER/BILL/OTHER), status(OPEN/ACK/RESOLVED), assignedTo, resolvedAt | (restaurantId,status,createdAt) |
| **Bill** | restaurantId, orderIds[], subtotal, discounts, tax, serviceCharge, tip, total, amountPaid, status(OPEN/PARTIAL/PAID/VOID), splitMode, receiptUrl | (restaurantId,status); unique open bill per table session |
| **BillSplit** | restaurantId, billId, label, mode(EQUAL/ITEMS/CUSTOM), itemRefs[], amount, status, payerContact | (billId) |
| **Payment** | restaurantId, billId, splitId, provider(RAZORPAY/STRIPE/CASH), providerOrderId, providerPaymentId, method, amount, currency, status(CREATED/PENDING/SUCCEEDED/FAILED/REFUNDED), verifiedAt, rawEventIds[] | **unique** providerPaymentId (sparse); unique webhook eventId (separate `WebhookEvent` collection for idempotency) |
| **Coupon** | restaurantId, code, type(PCT/FLAT), value, minSpend, maxDiscount, validFrom/To, usageLimit, usedCount, perCustomerLimit, isActive | unique (restaurantId,code) |
| **LoyaltyAccount** | restaurantId, customerId, points, tier | unique (restaurantId,customerId) |
| **LoyaltyTransaction** | restaurantId, accountId, type(EARN/REDEEM/ADJUST), points, orderId, rewardId | unique (orderId,type) → no double-earn |
| **Review** | restaurantId, orderId, customerId, rating(1-5), comment, itemRatings[], reply | unique (orderId) ; only creatable when order PAID |
| **Notification** | restaurantId, recipientUserId/role/tableId, type, payload, readAt | (restaurantId,recipient,createdAt) TTL optional |
| **GameSession** | restaurantId, gameKey, hostTableId, players[{tableId,score}], state, status, expiresAt | TTL on expiresAt |
| *Support:* **AuditLog** (restaurantId, actorId, action, entity, diff, ip), **WebhookEvent** (provider, eventId unique, processedAt), **Counter** (orderNumber sequences), **Reward** (restaurantId, name, pointsCost, active) | | |

## Order state machine
`PENDING → ACCEPTED → PREPARING → READY → SERVED` ; `PENDING|ACCEPTED|PREPARING → CANCELLED`. Transitions validated server-side, role-gated (kitchen: accept/prepare/ready; waiter: served; manager: cancel), each writing `OrderStatusHistory` in the same transaction, guarded by `version`.

## Migrations & seeds
`migrate-mongo` for index creation and data changes (`apps/api/migrations/`). Seed script: 1 demo restaurant, owner/manager/waiter/kitchen users, 12 tables, categories, ~30 items w/ variants & allergens, stations, coupons, rewards — created through services, not hand-inserted.
