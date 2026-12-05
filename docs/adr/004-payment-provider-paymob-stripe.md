# ADR-004: طبقة الدفع الموحدة (Stripe + Paymob + COD)

- **الحالة:** معتمد
- **السياق:** يحتاج السوق المصري إلى بوابة محلية (Paymob) بجانب البطاقات الدولية (Stripe) والدفع عند الاستلام (COD) بضوابط.
- **القرار:** إنشاء واجهة `PaymentProvider` موحدة في `src/features/payments/providers/` بحيث يتعامل منطق الطلبات مع واجهة واحدة (`createCheckoutSession`, `verifyWebhook`, `refund`)، مع حصر تأكيد الدفع الإلكتروني في Webhook Routes فقط (`/api/webhooks/stripe`, `/api/webhooks/paymob`) والتحقق من التوقيع وIdempotency Key.
- **النتائج:** عزل كامل لمنطق الطلبات عن تفاصيل كل بوابة، ومنع أي تزوير للدفع من المتصفح.
