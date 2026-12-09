plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.serialization") version "2.0.21" apply false
}

// No Windows, se o caminho do repositório contiver caracteres acentuados (ex: "progrmação"),
// o worker JUnit/@argfile do JDK 17 falha ao resolver o classpath do buildDir.
// Redireciona automaticamente o buildDirectory para um caminho ASCII seguro apenas nesse cenário.
val hasNonAsciiPath = rootDir.absolutePath.any { it.code > 127 }
if (hasNonAsciiPath) {
    val asciiBuildRoot = file(
        "${System.getenv("LOCALAPPDATA") ?: System.getProperty("java.io.tmpdir")}/TetPlayerAndroidBuild"
    )
    allprojects {
        layout.buildDirectory.set(file("${asciiBuildRoot.absolutePath}/${project.name}"))
    }
}
