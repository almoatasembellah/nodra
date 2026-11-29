<?php

namespace App\Mail;

use App\Models\Order;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** To the team: a new order to confirm. */
class NewOrderMail extends Mailable
{
    public function __construct(public Order $order) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __('mail.team_subject', [
            'number' => $this->order->number,
            'total' => number_format((float) $this->order->total),
        ]));
    }

    public function content(): Content
    {
        return new Content(view: 'emails.order', with: [
            'order' => $this->order,
            'heading' => __('mail.team_heading'),
            'intro' => __('mail.team_intro', ['name' => $this->order->customer_name, 'phone' => $this->order->phone]),
            'link' => rtrim(config('nodra.frontend_url'), '/').'/admin/orders/'.$this->order->id,
            'linkLabel' => __('mail.open_admin'),
            'forTeam' => true,
        ]);
    }
}
