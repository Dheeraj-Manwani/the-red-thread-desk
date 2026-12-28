-- Payments moved from Razorpay to Cashfree: neutral column names, existing values kept.
ALTER TABLE "Order" RENAME COLUMN "razorpayLinkId" TO "paymentLinkId";
ALTER TABLE "Order" RENAME COLUMN "razorpayLinkUrl" TO "paymentLinkUrl";
ALTER TABLE "Order" RENAME COLUMN "razorpayPaymentId" TO "paymentId";
ALTER INDEX "Order_razorpayLinkId_key" RENAME TO "Order_paymentLinkId_key";
