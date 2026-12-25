import XCTest

/// Joue Primus comme une vraie personne sur un iPhone simulé : inscription, rappels, fermeture, réouverture.
/// L'appli est préparée avec « --essai » : diag.js affiche un bandeau de contrôle que ce test lit.
final class ParcoursTests: XCTestCase {
    let app = XCUIApplication()

    override func setUp() { continueAfterFailure = false }

    func photo(_ nom: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = nom
        a.lifetime = .keepAlways
        add(a)
    }

    func touche(_ texte: String, attente: TimeInterval = 40) {
        let b = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS %@", texte))
        let ok = b.firstMatch.waitForExistence(timeout: attente)
        if !ok { photo("echec"); print("BOUTONS", app.webViews.buttons.allElementsBoundByIndex.map(\.label).joined(separator: " | ").prefix(3000)) }
        XCTAssertTrue(ok, "Bouton introuvable : \(texte)")
        // le même texte peut exister sous une fenêtre : on touche celui qui est devant
        let tous = b.allElementsBoundByIndex
        (tous.last { $0.isHittable } ?? tous.last ?? b.firstMatch).tap()
    }

    /// Attend qu'un texte s'affiche. Sinon, une photo montre où l'appli est restée.
    func ecran(_ texte: String) {
        let e = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", texte)).firstMatch
        let ok = e.waitForExistence(timeout: 40)
        if !ok { photo("echec") }
        XCTAssertTrue(ok, "Texte introuvable : \(texte)")
    }

    /// Attend que le bandeau de contrôle contienne ce texte.
    func controle(_ texte: String, attente: TimeInterval = 45) {
        let t = app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@ AND label CONTAINS %@", "DIAG", texte)).firstMatch
        let ok = t.waitForExistence(timeout: attente)
        let vu = app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "DIAG")).firstMatch
        print("CONTROLE \(texte) :", vu.exists ? vu.label : "aucun bandeau")
        if !ok { photo("echec") }
        continueAfterFailure = true // un contrôle raté n'empêche pas de voir les autres
        defer { continueAfterFailure = false }
        XCTAssertTrue(ok, "Contrôle raté : \(texte)")
    }

    func testParcours() {
        app.launch()
        sleep(15) // la première ouverture est lente sur une machine d'essai
        let prenom = app.webViews.textFields.matching(NSPredicate(format: "NOT label CONTAINS %@", "Ajouter une tâche")).firstMatch // l'accueil est déjà chargé derrière l'inscription
        XCTAssertTrue(prenom.waitForExistence(timeout: 90), "L'écran d'inscription ne s'affiche pas")
        photo("1-inscription")
        prenom.tap()
        prenom.typeText("Essai\n")
        touche("Continuer")
        ecran("Choisis tes 3 piliers")
        touche("Continuer")
        ecran("C’est parti")
        touche("C’est parti")
        touche("J’accepte")
        touche("C’est mon choix")
        touche("Plus tard")
        photo("2-accueil")

        for c in ["securise=oui", "chiffrement=oui", "partage=oui", "fichier=oui", "police=oui", "livre=oui", "base=essai", "brief=oui"] { controle(c) }

        touche("Oui, active")
        let ios = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let autorise = ios.alerts.buttons.element(boundBy: 1)
        XCTAssertTrue(autorise.waitForExistence(timeout: 15), "La question sur les notifications ne s'affiche pas")
        photo("3-autorisation")
        autorise.tap()
        controle("rappels=ok")
        photo("4-rappels-actives")

        app.terminate()
        app.launch()
        controle("prenom=Essai")
        controle("rappels=ok")
        photo("5-reouverture")
    }
}
