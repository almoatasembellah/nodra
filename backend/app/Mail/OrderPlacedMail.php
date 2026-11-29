<?php

namespace App\Mail;

use App\Models\Order;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** To the customer: "we got your order". */
class OrderPlacedMail extends Mailable
{
    public function __construct(public Order $order) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __('mail.placed_subject', ['number' => $this->order->number]));
    }

    public function content(): Content
    {
        return new Content(view: 'emails.order', with: [
            'order' => $this->order,
            'heading' => __('mail.placed_heading'),
            'intro' => $this->order->isOnline() ? __('mail.placed_intro_paid') : __('mail.placed_intro_cod'),
            'link' => rtrim(config('nodra.frontend_url'), '/').'/order/'.$this->order->number.'?token='.$this->order->access_token,
            'linkLabel' => __('mail.view_order'),
        ]);
    }
}
