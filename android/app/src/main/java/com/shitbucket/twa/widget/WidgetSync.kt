package com.shitbucket.twa.widget

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

// Background refresh: every 15 minutes, right after connecting, and after a task is ticked
object WidgetSync {
    private const val PERIODIC = "widgets-periodic"
    private const val NOW = "widgets-now"
    private const val TASKS = "widgets-tasks"

    private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun schedule(c: Context) {
        val req = PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES).setConstraints(online).build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun refreshNow(c: Context) {
        val req = OneTimeWorkRequestBuilder<SyncWorker>().setConstraints(online).build()
        WorkManager.getInstance(c).enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE, req)
    }

    // Only when the data is getting old, so frequent widget updates don't flood the server
    fun refreshSoon(c: Context) {
        if (WidgetStore.token(c) != null && WidgetStore.ageMillis(c) > 60_000) refreshNow(c)
    }

    fun setTask(c: Context, id: String, done: Boolean) {
        val req = OneTimeWorkRequestBuilder<SyncWorker>()
            .setConstraints(online)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .setInputData(workDataOf(SyncWorker.TASK_ID to id, SyncWorker.TASK_DONE to done))
            .build()
        // Queued in order, so quick taps on several tasks all go through
        WorkManager.getInstance(c).enqueueUniqueWork(TASKS, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    fun cancelAll(c: Context) {
        WorkManager.getInstance(c).cancelUniqueWork(PERIODIC)
    }
}

class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    companion object {
        const val TASK_ID = "task_id"
        const val TASK_DONE = "task_done"
    }

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val c = applicationContext
        val token = WidgetStore.token(c) ?: return@withContext Result.success()
        try {
            inputData.getString(TASK_ID)?.let { WidgetApi.setTask(token, it, inputData.getBoolean(TASK_DONE, true)) }
            WidgetStore.saveData(c, WidgetApi.fetch(token))
            WidgetRender.updateAll(c)
            Result.success()
        } catch (e: UnauthorizedException) {
            // Revoked under Settings → Devices: drop the token and show "Tap to connect"
            WidgetStore.setToken(c, null)
            WidgetRender.updateAll(c)
            Result.success()
        } catch (e: Exception) {
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }
}
