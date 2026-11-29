<?php

namespace App\Mail;

use App\Models\Order;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** To the customer: her order moved (confirmed / shipped / delivered / cancelled). */
class OrderStatusMail extends Mailable
{
    public function __construct(public Order $order, public string $status) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __("mail.status_subject_{$this->status}", ['number' => $this->order->number]));
    }

    public function content(): Content
    {
        return new Content(view: 'emails.order', with: [
            'order' => $this->order,
            'heading' => __("mail.status_heading_{$this->status}"),
            'intro' => __("mail.status_intro_{$this->status}", ['number' => $this->order->number]),
            'link' => rtrim(config('nodra.frontend_url'), '/').'/order/'.$this->order->number.'?token='.$this->order->access_token,
            'linkLabel' => __('mail.view_order'),
        ]);
    }
}
