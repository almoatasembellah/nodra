<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    /**
     * Refuse to run against any database whose name doesn't end with "_test"
     * (a cached config makes phpunit ignore phpunit.xml and hit the real DB).
     */
    public function createApplication()
    {
        $app = parent::createApplication();

        $db = (string) $app['config']->get('database.connections.'.$app['config']->get('database.default').'.database');
        if (! str_ends_with($db, '_test')) {
            throw new RuntimeException("Tests refused: database \"{$db}\" is not a *_test database. Run: php artisan config:clear");
        }

        return $app;
    }
}
