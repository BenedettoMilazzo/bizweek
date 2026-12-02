<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Role extends Model
{

    protected $table = 'roles';

    protected $guarded = ['id'];

    protected $casts = [
        'is_system' => 'boolean'
    ];

    public function permissions() { return $this->belongsToMany(Permission::class, 'role_permission'); }
}
