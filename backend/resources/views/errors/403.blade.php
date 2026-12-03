@include('errors.layout', [
    'code' => 403,
    'title' => 'Accesso non consentito',
    'message' => 'Non hai i permessi necessari per aprire questa risorsa.',
])
