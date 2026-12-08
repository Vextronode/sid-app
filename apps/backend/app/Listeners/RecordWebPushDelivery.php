<?php

namespace App\Listeners;

use App\Events\WebPushSubscriberChanged;
use App\Models\PushSubscription;
use NotificationChannels\WebPush\Events\NotificationFailed;
use NotificationChannels\WebPush\Events\NotificationSent;
use NotificationChannels\WebPush\PushSubscription as BasePushSubscription;

/**
 * Mencatat hasil pengiriman Web Push per perangkat untuk menu Pelanggan
 * Notifikasi: last_success_at saat berhasil, last_failed_at saat gagal.
 *
 * Langganan kedaluwarsa (404/410) sudah dihapus package sebelum
 * NotificationFailed dikirim; update by id di bawah tidak menemukan baris
 * sehingga tidak menghidupkannya kembali. Update lewat query dasar agar
 * updated_at (waktu langganan diperbarui) tidak ikut berubah.
 *
 * Sinyal realtime (WebPushSubscriberChanged) hanya dikirim saat status
 * perangkat berganti, mis. belum_teruji -> aktif atau aktif -> perlu_dicek,
 * bukan pada setiap push: satu pengumuman ke seluruh warga tidak membanjiri
 * layar Staf.
 */
class RecordWebPushDelivery
{
    public function handleSent(NotificationSent $event): void
    {
        $this->record($event->subscription, 'last_success_at');
    }

    public function handleFailed(NotificationFailed $event): void
    {
        $this->record($event->subscription, 'last_failed_at');
    }

    private function record(BasePushSubscription $subscription, string $column): void
    {
        $subscriptionId = $subscription->getKey();

        if ($subscriptionId === null) {
            return;
        }

        $now = now();

        PushSubscription::query()
            ->whereKey($subscriptionId)
            ->toBase()
            ->update([$column => $now]);

        // Langganan yang baru dihapus package (kedaluwarsa) sudah memberi
        // sinyal lewat observer-nya.
        if (! $subscription instanceof PushSubscription || ! $subscription->exists) {
            return;
        }

        $after = (clone $subscription)->forceFill([$column => $now]);

        if ($after->status() !== $subscription->status()) {
            WebPushSubscriberChanged::dispatch((string) $subscription->subscribable_id);
        }
    }
}
