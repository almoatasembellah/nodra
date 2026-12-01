<?php

namespace Database\Seeders;

use App\Models\Page;
use Illuminate\Database\Seeder;

/**
 * Starter content pages with PLACEHOLDER text: edit them from Admin → Pages.
 * Safe to re-run: existing pages are never overwritten.
 */
class PageSeeder extends Seeder
{
    public function run(): void
    {
        $pages = [
            'about' => ['عن نُدرة', 'About Nodra',
                "# حكاية نُدرة\n\nنُدرة متجر أزياء حريمي مصري. بنختار كل قطعة بإيدنا، بخامات حلوة وكميات قليلة.\n\n## إحنا بنهتم بإيه\n\n- قصّات مريحة تتلبس كتير\n- خامات بنجربها بنفسنا\n- صراحة في المقاسات والمخزون\n\n(النص ده مؤقت — غيّريه من لوحة التحكم ← الصفحات.)",
                "# The Nodra story\n\nNodra is an Egyptian womenswear store. We hand-pick every piece: good fabrics, small runs.\n\n## What we care about\n\n- Comfortable cuts you'll wear often\n- Fabrics we test ourselves\n- Honest sizing and stock\n\n(Placeholder text — edit it from Dashboard → Pages.)"],
            'shipping' => ['الشحن والتوصيل', 'Shipping & delivery',
                "# الشحن والتوصيل\n\nبنوصّل لكل محافظات مصر. سعر الشحن ومدة التوصيل بيظهروا في صفحة إتمام الطلب أول ما تختاري محافظتك.\n\n## المدة\n\n- القاهرة والجيزة: 1–3 أيام عمل\n- باقي المحافظات: 2–7 أيام عمل\n\nهنكلمك قبل الشحن عشان نأكد الطلب والميعاد.\n\n(النص ده مؤقت.)",
                "# Shipping & delivery\n\nWe deliver to every governorate in Egypt. The fee and delivery time show at checkout once you pick your governorate.\n\n## Timing\n\n- Cairo & Giza: 1–3 working days\n- Other governorates: 2–7 working days\n\nWe call you before shipping to confirm.\n\n(Placeholder text.)"],
            'returns' => ['الاستبدال والاسترجاع', 'Exchanges & returns',
                "# الاستبدال والاسترجاع\n\nلو القطعة مش مناسبة، تقدري تستبدليها أو ترجعيها خلال **14 يوم** من الاستلام، بشرط تكون بحالتها وبالتيكيت.\n\n## إزاي\n\n- كلمينا واتساب أو على الإيميل برقم الطلب\n- هنرتب مع المندوب ميعاد الاستلام\n\n(النص ده مؤقت — اكتبي سياستك الحقيقية.)",
                "# Exchanges & returns\n\nIf a piece doesn't work for you, exchange or return it within **14 days** of delivery, unworn and with tags.\n\n## How\n\n- Message us on WhatsApp or email with your order number\n- We'll arrange a courier pickup\n\n(Placeholder — write your real policy.)"],
            'size-guide' => ['دليل المقاسات', 'Size guide',
                "# دليل المقاسات\n\n## إزاي تقيسي\n\n- **الصدر:** حول أعرض جزء\n- **الوسط:** حول أضيق جزء\n- **الأرداف:** حول أعرض جزء\n\n(جدول المقاسات مؤقت — ضيفي مقاساتكم الحقيقية من لوحة التحكم.)",
                "# Size guide\n\n## How to measure\n\n- **Bust:** around the fullest part\n- **Waist:** around the narrowest part\n- **Hips:** around the fullest part\n\n(Placeholder — add your real size chart from the dashboard.)"],
            'contact' => ['تواصلي معانا', 'Contact us',
                "# تواصلي معانا\n\nموجودين نرد على أي سؤال عن المقاسات أو الطلبات.\n\n- واتساب: الرقم اللي في أسفل الصفحة\n- الإيميل: (هيتضاف قريب)\n\n(النص ده مؤقت.)",
                "# Contact us\n\nWe're happy to help with sizing or orders.\n\n- WhatsApp: the number at the bottom of the page\n- Email: (coming soon)\n\n(Placeholder text.)"],
            'privacy' => ['سياسة الخصوصية', 'Privacy policy',
                "# سياسة الخصوصية\n\nبنستخدم بياناتك (الاسم، الموبايل، العنوان، الإيميل) عشان نوصّل طلبك ونكلمك بخصوصه بس. مش بنبيع بياناتك لحد. الدفع الإلكتروني بيتم من خلال Paymob ومش بنشوف بيانات كارتك.\n\n(النص ده مؤقت — راجعيه مع مستشار قانوني.)",
                "# Privacy policy\n\nWe use your details (name, mobile, address, email) only to deliver your order and contact you about it. We never sell your data. Online payments go through Paymob; we never see your card details.\n\n(Placeholder — review it with a legal adviser.)"],
            'terms' => ['الشروط والأحكام', 'Terms & conditions',
                "# الشروط والأحكام\n\nبإتمام الطلب إنتي موافقة على الأسعار وتكلفة الشحن الظاهرة وقت الطلب. بنحتفظ بحق إلغاء أي طلب لو القطعة خلصت أو بيانات التواصل مش صحيحة، ولو كان مدفوع بنرجّع المبلغ كامل.\n\n(النص ده مؤقت — راجعيه مع مستشار قانوني.)",
                "# Terms & conditions\n\nBy placing an order you accept the prices and shipping cost shown at the time. We may cancel an order if a piece sells out or the contact details are wrong; paid orders are refunded in full.\n\n(Placeholder — review it with a legal adviser.)"],
        ];

        foreach ($pages as $slug => [$tAr, $tEn, $bAr, $bEn]) {
            Page::firstOrCreate(['slug' => $slug], [
                'title_ar' => $tAr, 'title_en' => $tEn, 'body_ar' => $bAr, 'body_en' => $bEn, 'is_published' => true,
            ]);
        }
    }
}
