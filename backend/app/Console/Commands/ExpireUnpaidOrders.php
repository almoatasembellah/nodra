<?php

namespace App\Console\Commands;

use App\Services\PaymentService;
use Illuminate\Console\Command;

class ExpireUnpaidOrders extends Command
{
    protected $signature = 'orders:expire-unpaid';

    protected $description = 'Cancel card/wallet orders that were not paid in time and put their pieces back in stock';

    public function handle(PaymentService $payments): int
    {
        $n = $payments->expireUnpaid();
        $this->info("Expired {$n} unpaid order(s).");

        return self::SUCCESS;
    }
}
