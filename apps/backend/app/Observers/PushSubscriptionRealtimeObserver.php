<?php

namespace App\Observers;

use App\Events\WebPushSubscriberChanged;
use App\Models\PushSubscription;

/**
 * Sinyal realtime untuk menu Pelanggan Notifikasi setiap kali perangkat
 * berlangganan, memperbarui langganannya, atau dihapus (berhenti
 * berlangganan, pindah akun, atau kedaluwarsa saat push dikirim).
 *
 * Hasil kirim push (last_success_at/last_failed_at) ditulis lewat query
 * dasar tanpa event model; sinyalnya dikirim RecordWebPushDelivery.
 */
class PushSubscriptionRealtimeObserver
{
    public function created(PushSubscription $subscription): void
    {
        $this->signal($subscription);
    }

    public function updated(PushSubscription $subscription): void
    {
        if (array_diff(array_keys($subscription->getChanges()), ['updated_at']) === []) {
            return;
        }

        $this->signal($subscription);
    }

    public function deleted(PushSubscription $subscription): void
    {
        $this->signal($subscription);
    }

    private function signal(PushSubscription $subscription): void
    {
        WebPushSubscriberChanged::dispatch((string) $subscription->subscribable_id);
    }
}
