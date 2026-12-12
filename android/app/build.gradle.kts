import java.util.Properties

plugins {
    id("com.android.application")
}

// 署名鍵はリポジトリに入れない。android/keystore.properties（.gitignore 済み）があればリリース署名に使う。
//   storeFile=/絶対パス/upload-keystore.jks
//   storePassword=...
//   keyAlias=upload
//   keyPassword=...
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

// アプリが表示するページはリポジトリ直下の index.html と fonts/ をそのまま使う（写しをコミットしない）
val webAssetsDir = layout.buildDirectory.dir("generated/webassets")
val copyWebAssets by tasks.registering(Sync::class) {
    from(rootProject.file("../index.html"))
    from(rootProject.file("../fonts")) { into("fonts") }
    into(webAssetsDir.map { it.dir("www") })
}

android {
    namespace = "io.github.shuzon.complexmetronome"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.shuzon.complexmetronome"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        if (keystoreProps.isNotEmpty()) {
            create("release") {
                storeFile = file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keystoreProps.isNotEmpty()) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets {
        getByName("main") {
            assets.srcDir(webAssetsDir)
        }
    }

    lint {
        // 依存ライブラリの新しい版が出ただけでは失敗にしない
        disable += "GradleDependency"
        disable += "AndroidGradlePluginVersion"
    }
}

tasks.named("preBuild") { dependsOn(copyWebAssets) }

dependencies {
    implementation("androidx.activity:activity:1.13.0")
    implementation("androidx.webkit:webkit:1.18.0")
}
