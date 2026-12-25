import XCTest

/// Ouvre l'appli d'essai : diag.js fait l'inscription puis demande les rappels, et ce test répond « Autoriser » comme une personne.
/// La suite (données gardées, rappels programmés, écrans) est vérifiée par diag.js à la réouverture, voir .github/workflows/iphone-essai.yml.
final class ParcoursTests: XCTestCase {
    func testAutoriserLesRappels() {
        XCUIApplication().launch()
        let bouton = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.buttons.element(boundBy: 1)
        XCTAssertTrue(bouton.waitForExistence(timeout: 300), "La question sur les notifications ne s'affiche pas")
        let photo = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        photo.name = "autorisation"
        photo.lifetime = .keepAlways
        add(photo)
        bouton.tap()
        sleep(8) // le temps de programmer les rappels
    }
}
