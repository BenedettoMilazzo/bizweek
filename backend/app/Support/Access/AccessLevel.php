<?php

namespace App\Support\Access;

/**
 * I quattro livelli di accesso della piattaforma.
 *  - admin:    gestisce ogni voce della sidebar del backoffice (ruoli "admin" e legacy "super_admin").
 *  - editor:   backoffice; potenzialmente ogni voce, ma l'admin puo' limitarle (ruolo "editor" e ruoli personalizzati).
 *  - user:     titolare/collaboratore di attivita': area riservata con i dati delle proprie attivita'.
 *  - customer: cliente del portale: segue le schede, ordini, messaggi, statistiche personali.
 */
final class AccessLevel
{
    public const ADMIN = 'admin';
    public const EDITOR = 'editor';
    public const USER = 'user';
    public const CUSTOMER = 'customer';

    public const ALL = [self::ADMIN, self::EDITOR, self::USER, self::CUSTOMER];

    /** Ruoli di piattaforma con accesso completo al backoffice. */
    public const ADMIN_ROLES = ['super_admin', 'admin'];

    /** Ruoli di piattaforma che NON danno accesso al backoffice. */
    public const NON_STAFF_ROLES = ['user', 'customer'];
}
