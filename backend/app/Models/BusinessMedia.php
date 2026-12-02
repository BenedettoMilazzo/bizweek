<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessMedia extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $table = 'business_media';

    protected $guarded = ['id'];

    protected $casts = [
        'variants' => 'array'
    ];

    protected $appends = ['url'];
    public function getUrlAttribute(): ?string
    {
        if ($this->kind === 'video_embed') {
            return $this->embed_provider === 'vimeo' ? 'https://player.vimeo.com/video/'.$this->embed_id : 'https://www.youtube-nocookie.com/embed/'.$this->embed_id;
        }
        return $this->path ? \Illuminate\Support\Facades\Storage::disk($this->disk ?: 'public')->url($this->path) : null;
    }
}
