<?php

namespace App\Console;

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * Define the application's command schedule.
     */
    protected function schedule(Schedule $schedule): void
    {
        $schedule->command('insegna:maintenance')->everyFifteenMinutes()->withoutOverlapping();
        $schedule->command('businesses:sync-google-ratings')->dailyAt('03:30')->withoutOverlapping();
        $schedule->command('sanctum:prune-expired --hours=24')->daily();
        $schedule->command('queue:prune-failed --hours=168')->daily();
    }

    /**
     * Register the commands for the application.
     */
    protected function commands(): void
    {
        $this->load(__DIR__.'/Commands');

        require base_path('routes/console.php');
    }
}
